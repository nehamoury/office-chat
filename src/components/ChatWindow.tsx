"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  CheckCheck,
  Download,
  Forward,
  MoreVertical,
  Pencil,
  Pin,
  Reply,
  Search,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import AttachmentIcon from "@/components/AttachmentIcon";
import {
  getAttachmentKind,
  getAttachmentName,
  isBrowserImage,
} from "@/lib/attachments";
import {
  getSupabaseClient,
  type ChatTarget,
  type Group,
  type Message,
  type Profile,
} from "@/lib/supabase";

interface ChatWindowProps {
  currentUser: Profile;
  target: ChatTarget;
  users: Profile[];
  groups: Group[];
  isOnline: boolean;
  isTyping: boolean;
  theme: "dark" | "light";
  onReply: (msg: Message) => void;
  onBack?: () => void;
}

const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "🙏", "🔥"];

function formatDateLabel(isoString: string): string {
  const date = new Date(isoString);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ChatWindow({
  currentUser,
  target,
  users,
  groups,
  isOnline,
  isTyping,
  theme,
  onReply,
  onBack,
}: ChatWindowProps) {
  const isLight = theme === "light";
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [forwardingMsg, setForwardingMsg] = useState<Message | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  const isGroup = target.type === "group";
  const isSelfChat =
    target.type === "user" && target.user.id === currentUser.id;
  const targetId = isGroup ? target.group.id : target.user.id;
  const displayName = isGroup
    ? target.group.name
    : isSelfChat
    ? "Saved Messages (You)"
    : target.user.username;

  useEffect(() => {
    const supabase = getSupabaseClient();
    let isMounted = true;

    async function loadMessages() {
      setLoading(true);
      let query = supabase.from("messages").select("*");

      if (isGroup) {
        query = query.eq("group_id", targetId);
      } else if (isSelfChat) {
        query = query
          .eq("sender_id", currentUser.id)
          .eq("receiver_id", currentUser.id);
      } else {
        query = query.or(
          `and(sender_id.eq.${currentUser.id},receiver_id.eq.${targetId}),and(sender_id.eq.${targetId},receiver_id.eq.${currentUser.id})`
        );
      }

      const { data, error } = await query.order("created_at", {
        ascending: true,
      });

      if (!isMounted) return;
      if (!error && data) {
        const list = data as Message[];
        setMessages(list);

        if (!isGroup && !isSelfChat) {
          const unreadIds = list
            .filter(
              (m) => m.sender_id === targetId && !m.is_read && !m.is_deleted
            )
            .map((m) => m.id);
          if (unreadIds.length > 0) {
            await supabase
              .from("messages")
              .update({ is_read: true })
              .in("id", unreadIds);
          }
        }
      }
      setLoading(false);
    }

    loadMessages();

    const channel = supabase
      .channel(`chat-${currentUser.id}-${targetId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        async (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string })?.id;
            if (deletedId) {
              setMessages((prev) => prev.filter((m) => m.id !== deletedId));
            }
            return;
          }

          const msg = payload.new as Message;
          const belongsToChat = isGroup
            ? msg.group_id === targetId
            : isSelfChat
            ? !msg.group_id &&
              msg.sender_id === currentUser.id &&
              msg.receiver_id === currentUser.id
            : !msg.group_id &&
              ((msg.sender_id === currentUser.id &&
                msg.receiver_id === targetId) ||
                (msg.sender_id === targetId &&
                  msg.receiver_id === currentUser.id));

          if (!belongsToChat) return;

          if (payload.eventType === "INSERT") {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
            if (!isGroup && !isSelfChat && msg.sender_id === targetId) {
              await supabase
                .from("messages")
                .update({ is_read: true })
                .eq("id", msg.id);
            }
          } else if (payload.eventType === "UPDATE") {
            setMessages((prev) =>
              prev.map((m) => (m.id === msg.id ? msg : m))
            );
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [currentUser.id, targetId, isGroup, isSelfChat]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages.length, isTyping]);

  function getSenderName(senderId: string): string {
    if (senderId === currentUser.id) return "You";
    return users.find((u) => u.id === senderId)?.username ?? "User";
  }

  async function handleSaveEdit(msgId: string) {
    const trimmed = editText.trim();
    if (!trimmed) return;
    const supabase = getSupabaseClient();
    await supabase
      .from("messages")
      .update({ content: trimmed, is_edited: true })
      .eq("id", msgId);
    setEditingId(null);
    setEditText("");
  }

  async function handleDelete(msgId: string) {
    const supabase = getSupabaseClient();
    await supabase
      .from("messages")
      .update({
        is_deleted: true,
        content: null,
        image_url: null,
        audio_url: null,
        is_pinned: false,
      })
      .eq("id", msgId);
    setActiveMenuId(null);
  }

  async function handleTogglePin(msg: Message) {
    const supabase = getSupabaseClient();
    await supabase
      .from("messages")
      .update({ is_pinned: !msg.is_pinned })
      .eq("id", msg.id);
    setActiveMenuId(null);
  }

  async function handleToggleReaction(msg: Message, emoji: string) {
    const supabase = getSupabaseClient();
    const current = { ...(msg.reactions ?? {}) };
    const list = new Set(current[emoji] ?? []);
    if (list.has(currentUser.id)) {
      list.delete(currentUser.id);
    } else {
      list.add(currentUser.id);
    }
    if (list.size === 0) {
      delete current[emoji];
    } else {
      current[emoji] = Array.from(list);
    }
    await supabase
      .from("messages")
      .update({ reactions: current })
      .eq("id", msg.id);
    setActiveMenuId(null);
  }

  async function handleForwardTo(dest: ChatTarget) {
    if (!forwardingMsg) return;
    const supabase = getSupabaseClient();
    const payload = {
      sender_id: currentUser.id,
      receiver_id: dest.type === "user" ? dest.user.id : null,
      group_id: dest.type === "group" ? dest.group.id : null,
      content: forwardingMsg.content,
      image_url: forwardingMsg.image_url,
      audio_url: forwardingMsg.audio_url ?? null,
    };
    await supabase.from("messages").insert(payload);
    setForwardingMsg(null);
  }

  function renderAttachment(url: string, isMine: boolean) {
    const kind = getAttachmentKind(url);
    const name = getAttachmentName(url);

    const linkClass = `mb-1.5 flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition ${
      isMine
        ? "bg-black/20 hover:bg-black/30 text-white"
        : isLight
        ? "bg-white/75 hover:bg-white text-slate-900"
        : "bg-[#071329]/55 hover:bg-[#071329]/80 text-[#F4F7FF]"
    }`;

    if (kind === "image" && isBrowserImage(url)) {
      return (
        <button
          type="button"
          onClick={() => setLightboxUrl(url)}
          className="block mb-1.5 text-left"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={name}
            className="max-h-60 w-auto rounded-xl object-cover cursor-zoom-in"
          />
        </button>
      );
    }

    if (kind === "video") {
      return (
        <div
          className={`mb-1.5 overflow-hidden rounded-xl ${
            isMine
              ? "bg-black/20"
              : isLight
              ? "bg-white/75"
              : "bg-[#071329]/55"
          }`}
        >
          <video controls src={url} className="max-h-60 w-full rounded-xl" />
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            download
            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <AttachmentIcon
                kind={kind}
                className="h-4 w-4 shrink-0 text-[#38C8F5]"
              />
              <span className="truncate">{name}</span>
            </span>
            <Download className="h-3.5 w-3.5 shrink-0 opacity-80" />
          </a>
        </div>
      );
    }

    if (kind === "audio") {
      return (
        <div className="mb-1.5 flex flex-col gap-1">
          <audio controls src={url} className="h-9 max-w-60" />
          <span className="flex items-center gap-1 text-[10px] opacity-80">
            <AttachmentIcon kind={kind} className="h-3 w-3" />
            <span className="truncate">{name}</span>
          </span>
        </div>
      );
    }

    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        download
        className={linkClass}
      >
        <AttachmentIcon
          kind={kind}
          className="h-4 w-4 shrink-0 text-[#38C8F5]"
        />
        <span className="truncate font-medium">{name}</span>
        <Download className="h-3.5 w-3.5 shrink-0 opacity-80" />
      </a>
    );
  }

  const pinnedMessages = messages.filter((m) => m.is_pinned && !m.is_deleted);
  const latestPinned = pinnedMessages[pinnedMessages.length - 1];

  const visibleMessages = inChatQuery.trim()
    ? messages.filter(
        (m) =>
          (m.content ?? "")
            .toLowerCase()
            .includes(inChatQuery.trim().toLowerCase()) ||
          (m.image_url
            ? getAttachmentName(m.image_url)
                .toLowerCase()
                .includes(inChatQuery.trim().toLowerCase())
            : false)
      )
    : messages;

  let lastDateLabel = "";

  return (
    <div
      className={`relative flex flex-1 flex-col min-h-0 overflow-hidden ${
        isLight
          ? "bg-gradient-to-br from-[#F4F8FF] via-[#EAF2FF] to-[#DFECFF] text-slate-900"
          : "bg-gradient-to-br from-[#071329] via-[#091836] to-[#061024] text-[#F4F7FF]"
      }`}
    >
      {/* Subtle Ambient Background Shapes */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-32 right-0 h-[420px] w-[420px] rounded-full blur-3xl ${
          isLight ? "bg-[#2998FF]/15" : "bg-[#2998FF]/12"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-36 left-1/4 h-[380px] w-[380px] rounded-full blur-3xl ${
          isLight ? "bg-[#38C8F5]/15" : "bg-[#38C8F5]/8"
        }`}
      />

      {/* Premium Glass Chat Header */}
      <header
        className={`relative z-20 shrink-0 flex items-center justify-between border-b px-4 py-3 ${
          isLight
            ? "glass-panel-light text-slate-900"
            : "glass-panel text-[#F4F7FF]"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to conversations"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border md:hidden transition ${
                isLight
                  ? "border-slate-200 bg-white text-slate-700"
                  : "border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.45)] text-[#F4F7FF]"
              }`}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div
            style={
              !isGroup && !isSelfChat
                ? { backgroundColor: target.user.avatar_color || "#2998FF" }
                : undefined
            }
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm ${
              isGroup
                ? "bg-gradient-to-br from-indigo-500 to-blue-600"
                : isSelfChat
                ? "bg-gradient-to-br from-[#38C8F5] to-[#2998FF]"
                : ""
            }`}
          >
            {isGroup ? (
              <UsersRound className="h-4 w-4" />
            ) : isSelfChat ? (
              <Bookmark className="h-4 w-4" />
            ) : (
              target.user.username.charAt(0).toUpperCase()
            )}
            {!isGroup && !isSelfChat && isOnline && (
              <span
                className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 bg-emerald-400 ${
                  isLight ? "border-white" : "border-[#0B1B38]"
                }`}
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-sm">{displayName}</p>
            <p
              className={`flex items-center gap-1.5 text-[11px] ${
                isTyping
                  ? "text-[#38C8F5] font-medium"
                  : isOnline
                  ? "text-emerald-400"
                  : isLight
                  ? "text-slate-500"
                  : "text-[#A9BAD6]"
              }`}
            >
              {!isGroup && !isSelfChat && isOnline && !isTyping && (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
              <span>
                {isGroup
                  ? isTyping
                    ? "Someone is typing..."
                    : "Group conversation"
                  : isSelfChat
                  ? "Personal notes, files & voice"
                  : isTyping
                  ? "typing..."
                  : isOnline
                  ? "Online"
                  : "Offline"}
              </span>
            </p>
          </div>
        </div>

        {/* Right Header Controls */}
        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowInChatSearch((p) => !p);
              setInChatQuery("");
            }}
            title="Search in conversation"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 ${
              showInChatSearch
                ? "border-[#2998FF] bg-[#2998FF] text-white"
                : isLight
                ? "border-slate-200 bg-white/80 text-slate-600 hover:text-[#2998FF]"
                : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.45)] text-[#A9BAD6] hover:text-white hover:border-[#2998FF]/50"
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowHeaderMenu((p) => !p)}
            title="More options"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 ${
              isLight
                ? "border-slate-200 bg-white/80 text-slate-600 hover:text-[#2998FF]"
                : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.45)] text-[#A9BAD6] hover:text-white hover:border-[#2998FF]/50"
            }`}
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {showHeaderMenu && (
            <div
              className={`absolute right-0 top-11 z-30 w-44 rounded-2xl border p-1.5 text-xs shadow-xl ${
                isLight
                  ? "border-slate-200 bg-white text-slate-800"
                  : "border-[rgba(110,160,255,0.2)] bg-[#0B1B38] text-[#F4F7FF]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setShowInChatSearch(true);
                  setShowHeaderMenu(false);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-[#2998FF]/20 transition"
              >
                <Search className="h-3.5 w-3.5 text-[#38C8F5]" />
                <span>Search messages</span>
              </button>
              {onBack && (
                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    onBack();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-[#2998FF]/20 transition"
                >
                  <X className="h-3.5 w-3.5 text-[#A9BAD6]" />
                  <span>Close chat</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* In-Chat Search Bar */}
      {showInChatSearch && (
        <div
          className={`relative z-10 flex items-center gap-2 border-b px-4 py-2 ${
            isLight
              ? "border-slate-200 bg-white/75"
              : "border-[rgba(110,160,255,0.14)] bg-[#0B1B38]/75"
          }`}
        >
          <Search className="h-3.5 w-3.5 text-[#38C8F5]" />
          <input
            type="text"
            autoFocus
            value={inChatQuery}
            onChange={(e) => setInChatQuery(e.target.value)}
            placeholder="Filter messages in this conversation..."
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-[#A9BAD6]/70"
          />
          <button
            type="button"
            onClick={() => {
              setInChatQuery("");
              setShowInChatSearch(false);
            }}
            className="text-[#A9BAD6] hover:text-rose-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {latestPinned && (
        <div
          className={`relative z-10 flex items-center justify-between gap-3 border-b px-4 py-2 text-xs ${
            isLight
              ? "border-[#2998FF]/20 bg-[#EBF4FF]/80 text-slate-800"
              : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.45)] text-[#F4F7FF]"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="h-3.5 w-3.5 shrink-0 text-[#38C8F5]" />
            <span className="truncate font-medium">
              {latestPinned.content ||
                (latestPinned.audio_url
                  ? "Voice message"
                  : latestPinned.image_url
                  ? getAttachmentName(latestPinned.image_url)
                  : "Pinned message")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleTogglePin(latestPinned)}
            className="shrink-0 text-[11px] font-medium text-[#38C8F5] hover:underline"
          >
            Unpin
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div
        ref={messagesContainerRef}
        className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 space-y-2.5 scroll-smooth"
      >
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-[#A9BAD6]">Loading conversation...</p>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-4">
            {/* Polished Empty State Illustration */}
            <div className="relative mb-5 flex items-center justify-center">
              <div className="absolute h-28 w-28 rounded-full bg-[#2998FF]/25 blur-2xl" />
              <svg
                width="124"
                height="96"
                viewBox="0 0 124 96"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="relative drop-shadow-[0_12px_28px_rgba(41,152,255,0.35)]"
              >
                <defs>
                  <linearGradient
                    id="bubbleMain"
                    x1="18"
                    y1="10"
                    x2="86"
                    y2="68"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#38C8F5" />
                    <stop offset="1" stopColor="#1A73E8" />
                  </linearGradient>
                  <linearGradient
                    id="bubbleGlass"
                    x1="50"
                    y1="30"
                    x2="110"
                    y2="84"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#F4F7FF" stopOpacity="0.65" />
                    <stop offset="1" stopColor="#2998FF" stopOpacity="0.25" />
                  </linearGradient>
                </defs>
                {/* Back left small bubble */}
                <rect
                  x="8"
                  y="32"
                  width="46"
                  height="34"
                  rx="12"
                  fill="rgba(25,55,105,0.55)"
                  stroke="rgba(110,160,255,0.28)"
                />
                {/* Main glowing blue bubble */}
                <rect
                  x="26"
                  y="10"
                  width="64"
                  height="46"
                  rx="16"
                  fill="url(#bubbleMain)"
                />
                <circle cx="46" cy="33" r="3.5" fill="#F4F7FF" />
                <circle cx="58" cy="33" r="3.5" fill="#F4F7FF" />
                <circle cx="70" cy="33" r="3.5" fill="#F4F7FF" />
                {/* Front glass bubble */}
                <rect
                  x="48"
                  y="34"
                  width="62"
                  height="44"
                  rx="15"
                  fill="url(#bubbleGlass)"
                  stroke="rgba(244,247,255,0.35)"
                />
                <circle cx="67" cy="56" r="3" fill="#F4F7FF" fillOpacity="0.9" />
                <circle cx="79" cy="56" r="3" fill="#F4F7FF" fillOpacity="0.9" />
                <circle cx="91" cy="56" r="3" fill="#F4F7FF" fillOpacity="0.9" />
              </svg>
            </div>
            <h3 className="text-lg font-bold tracking-tight">
              {inChatQuery ? "No Matching Messages" : "Start a Conversation"}
            </h3>
            <p
              className={`mt-1.5 max-w-xs text-xs leading-relaxed ${
                isLight ? "text-slate-500" : "text-[#A9BAD6]"
              }`}
            >
              {inChatQuery
                ? `No messages matched "${inChatQuery}".`
                : `Send a message to begin chatting with ${displayName}.`}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.sender_id === currentUser.id;
            const dateLabel = formatDateLabel(msg.created_at);
            const showDate = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            const repliedMsg = msg.reply_to_id
              ? messages.find((m) => m.id === msg.reply_to_id)
              : null;
            const reactionEntries = Object.entries(msg.reactions ?? {}).filter(
              ([, ids]) => ids.length > 0
            );

            return (
              <div key={msg.id}>
                {showDate && (
                  <div className="my-4 flex justify-center">
                    <span
                      className={`rounded-full border px-3.5 py-1 text-[11px] font-medium ${
                        isLight
                          ? "border-slate-200 bg-white/80 text-slate-600"
                          : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.45)] text-[#A9BAD6]"
                      }`}
                    >
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div
                  className={`animate-msg-in group flex flex-col ${
                    isMine ? "items-end" : "items-start"
                  }`}
                >
                  <div className="relative flex items-end gap-1.5 max-w-[85%] sm:max-w-md min-w-0">
                    {!isMine && !msg.is_deleted && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMenuId(
                            activeMenuId === msg.id ? null : msg.id
                          )
                        }
                        className="order-2 opacity-0 group-hover:opacity-100 rounded-lg p-1 text-[#A9BAD6] hover:bg-[rgba(41,152,255,0.2)] transition"
                        title="Message actions"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {isMine && !msg.is_deleted && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMenuId(
                            activeMenuId === msg.id ? null : msg.id
                          )
                        }
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-[#A9BAD6] hover:bg-[rgba(41,152,255,0.2)] transition"
                        title="Message actions"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <div
                      className={`min-w-0 max-w-full rounded-2xl px-3.5 py-2.5 text-sm transition ${
                        msg.is_deleted
                          ? isLight
                            ? "bg-slate-200 text-slate-500 italic"
                            : "bg-[rgba(25,55,105,0.28)] text-[#A9BAD6] italic border border-[rgba(110,160,255,0.12)]"
                          : isMine
                          ? "bg-gradient-to-br from-[#2998FF] to-[#1A73E8] text-white rounded-br-sm shadow-[0_4px_18px_rgba(41,152,255,0.25)]"
                          : isLight
                          ? "glass-card-light text-slate-900 rounded-bl-sm shadow-sm"
                          : "glass-card text-[#F4F7FF] rounded-bl-sm shadow-sm"
                      }`}
                    >
                      {isGroup && !isMine && !msg.is_deleted && (
                        <p className="mb-1 text-[11px] font-semibold text-[#38C8F5]">
                          {getSenderName(msg.sender_id)}
                        </p>
                      )}

                      {repliedMsg && !msg.is_deleted && (
                        <div
                          className={`mb-2 rounded-xl border-l-2 px-2.5 py-1.5 text-[11px] ${
                            isMine
                              ? "border-[#38C8F5] bg-black/20 text-blue-50"
                              : isLight
                              ? "border-[#2998FF] bg-white/70 text-slate-700"
                              : "border-[#38C8F5] bg-[#071329]/55 text-[#A9BAD6]"
                          }`}
                        >
                          <p className="font-semibold">
                            {getSenderName(repliedMsg.sender_id)}
                          </p>
                          <p className="truncate opacity-90">
                            {repliedMsg.content ||
                              (repliedMsg.audio_url
                                ? "Voice message"
                                : repliedMsg.image_url
                                ? getAttachmentName(repliedMsg.image_url)
                                : "")}
                          </p>
                        </div>
                      )}

                      {msg.is_deleted ? (
                        <p className="text-xs">This message was deleted</p>
                      ) : editingId === msg.id ? (
                        <div className="space-y-2 min-w-48">
                          <input
                            type="text"
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="w-full rounded-lg bg-white/95 px-2.5 py-1 text-xs text-slate-900 outline-none"
                          />
                          <div className="flex gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(msg.id)}
                              className="rounded-lg bg-emerald-500 px-2.5 py-1 font-medium text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg bg-slate-700 px-2.5 py-1 text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.audio_url && (
                            <audio
                              controls
                              src={msg.audio_url}
                              className="mb-1.5 h-9 max-w-60"
                            />
                          )}

                          {msg.image_url && renderAttachment(msg.image_url, isMine)}

                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
                              {msg.content}
                            </p>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? "text-blue-100/90" : "text-[#A9BAD6]"
                            }`}
                          >
                            {msg.is_pinned && (
                              <Pin className="h-2.5 w-2.5 text-[#38C8F5]" />
                            )}
                            {msg.is_edited && <span>(edited)</span>}
                            <span>
                              {new Date(msg.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            {isMine && (
                              <CheckCheck
                                className={`h-3.5 w-3.5 ${
                                  msg.is_read
                                    ? "text-[#38C8F5]"
                                    : "text-blue-100/70"
                                }`}
                              />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Reaction Pills */}
                  {reactionEntries.length > 0 && !msg.is_deleted && (
                    <div className="mt-1 flex flex-wrap gap-1 px-1">
                      {reactionEntries.map(([emoji, userIds]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg, emoji)}
                          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                            userIds.includes(currentUser.id)
                              ? "border-[#38C8F5] bg-[#2998FF]/25 text-white"
                              : isLight
                              ? "border-slate-200 bg-white text-slate-700"
                              : "border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.5)] text-[#F4F7FF]"
                          }`}
                        >
                          <span>{emoji}</span>
                          <span>{userIds.length}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Context Action Menu */}
                  {activeMenuId === msg.id && !msg.is_deleted && (
                    <div
                      className={`mt-1.5 z-20 flex flex-wrap items-center gap-1 rounded-2xl border p-1.5 text-xs shadow-xl ${
                        isLight
                          ? "border-slate-200 bg-white text-slate-800"
                          : "border-[rgba(110,160,255,0.2)] bg-[#0B1B38] text-[#F4F7FF]"
                      }`}
                    >
                      {REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleToggleReaction(msg, emoji)}
                          className="rounded-lg px-1.5 py-0.5 hover:bg-[#2998FF]/20 transition"
                        >
                          {emoji}
                        </button>
                      ))}
                      <span className="mx-1 opacity-25">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          onReply(msg);
                          setActiveMenuId(null);
                        }}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[#2998FF]/20"
                      >
                        <Reply className="h-3 w-3" />
                        <span>Reply</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForwardingMsg(msg);
                          setActiveMenuId(null);
                        }}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[#2998FF]/20"
                      >
                        <Forward className="h-3 w-3" />
                        <span>Forward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePin(msg)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[#2998FF]/20"
                      >
                        <Pin className="h-3 w-3" />
                        <span>{msg.is_pinned ? "Unpin" : "Pin"}</span>
                      </button>
                      {isMine && msg.content && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditText(msg.content ?? "");
                            setActiveMenuId(null);
                          }}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[#2998FF]/20"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      )}
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => handleDelete(msg.id)}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Forward Modal */}
      {forwardingMsg && (
        <div
          onClick={() => setForwardingMsg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071329]/80 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-4 shadow-2xl ${
              isLight
                ? "border-slate-200 bg-white text-slate-900"
                : "border-[rgba(110,160,255,0.22)] bg-[#0B1B38] text-[#F4F7FF]"
            }`}
          >
            <h3 className="text-sm font-bold mb-3">Forward Message To</h3>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleForwardTo({ type: "group", group: g })}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-[#2998FF] hover:text-white transition"
                >
                  <UsersRound className="h-3.5 w-3.5" />
                  <span>{g.name}</span>
                </button>
              ))}
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleForwardTo({ type: "user", user: u })}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-[#2998FF] hover:text-white transition"
                >
                  <span
                    style={{ backgroundColor: u.avatar_color || "#2998FF" }}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  >
                    {u.username.charAt(0).toUpperCase()}
                  </span>
                  <span>{u.username}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setForwardingMsg(null)}
              className="mt-3 w-full rounded-xl bg-[rgba(25,55,105,0.6)] py-2 text-xs font-medium text-[#F4F7FF] hover:opacity-90"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071329]/90 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl flex flex-col items-center gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Full size"
              className="max-h-[80vh] w-auto rounded-2xl object-contain shadow-2xl"
            />
            <div className="flex gap-3">
              <a
                href={lightboxUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-xl bg-[#2998FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A73E8]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Open / Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="rounded-xl bg-[rgba(25,55,105,0.7)] px-4 py-2 text-xs font-medium text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
