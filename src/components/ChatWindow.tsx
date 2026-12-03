"use client";

import { useEffect, useRef, useState } from "react";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import { getSupabaseClient, type Message, type Profile } from "@/lib/supabase";

interface ChatWindowProps {
  currentUser: Profile;
  selectedUser: Profile;
  isOnline: boolean;
  isTyping: boolean;
  theme: "dark" | "light";
  onBack?: () => void;
}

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
  selectedUser,
  isOnline,
  isTyping,
  theme,
  onBack,
}: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isSelfChat = currentUser.id === selectedUser.id;
  const isLight = theme === "light";

  useEffect(() => {
    const supabase = getSupabaseClient();
    let isMounted = true;

    async function loadMessages() {
      setLoading(true);
      const filter = isSelfChat
        ? `and(sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id})`
        : `and(sender_id.eq.${currentUser.id},receiver_id.eq.${selectedUser.id}),and(sender_id.eq.${selectedUser.id},receiver_id.eq.${currentUser.id})`;

      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .or(filter)
        .order("created_at", { ascending: true });

      if (!isMounted) return;
      if (!error && data) {
        setMessages(data as Message[]);
      }
      setLoading(false);
    }

    loadMessages();

    const channel = supabase
      .channel(`chat-${currentUser.id}-${selectedUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const incoming = payload.new as Message;
          const belongsToChat = isSelfChat
            ? incoming.sender_id === currentUser.id &&
              incoming.receiver_id === currentUser.id
            : (incoming.sender_id === currentUser.id &&
                incoming.receiver_id === selectedUser.id) ||
              (incoming.sender_id === selectedUser.id &&
                incoming.receiver_id === currentUser.id);

          if (!belongsToChat) return;

          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [currentUser.id, selectedUser.id, isSelfChat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  let lastDateLabel = "";

  return (
    <div
      className={`flex flex-1 flex-col min-h-0 ${
        isLight ? "bg-[#efeae2]" : "bg-[#0b141a]"
      }`}
    >
      {/* Chat Header */}
      <header
        className={`flex items-center gap-3 border-b px-4 py-3 ${
          isLight
            ? "border-zinc-200 bg-[#f0f2f5] text-zinc-900"
            : "border-zinc-800 bg-[#202c33] text-zinc-100"
        }`}
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={`rounded-md px-2.5 py-1 text-xs md:hidden ${
              isLight ? "bg-zinc-200 text-zinc-800" : "bg-zinc-700/70"
            }`}
          >
            Back
          </button>
        )}
        <div
          className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white ${
            isSelfChat ? "bg-teal-600" : "bg-emerald-600"
          }`}
        >
          {isSelfChat ? "★" : selectedUser.username.charAt(0).toUpperCase()}
          {!isSelfChat && isOnline && (
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 bg-emerald-400 ${
                isLight ? "border-[#f0f2f5]" : "border-[#202c33]"
              }`}
            />
          )}
        </div>
        <div>
          <p className="font-semibold text-sm">
            {isSelfChat ? "Saved Messages (You)" : selectedUser.username}
          </p>
          <p
            className={`text-[11px] ${
              isTyping
                ? "text-emerald-500 font-medium"
                : isOnline
                ? "text-emerald-500"
                : isLight
                ? "text-zinc-500"
                : "text-zinc-400"
            }`}
          >
            {isSelfChat
              ? "Personal notes, images & files"
              : isTyping
              ? "typing..."
              : isOnline
              ? "Online"
              : "Offline"}
          </p>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {loading ? (
          <p
            className={`text-center text-sm ${
              isLight ? "text-zinc-600" : "text-zinc-400"
            }`}
          >
            Loading messages...
          </p>
        ) : messages.length === 0 ? (
          <div
            className={`mx-auto mt-10 max-w-sm rounded-xl px-4 py-3 text-center text-xs shadow-sm ${
              isLight
                ? "bg-white/90 text-zinc-600"
                : "bg-[#182229] text-zinc-400"
            }`}
          >
            No messages yet. Neeche se message, file ya screenshot (Ctrl+V)
            bhejein!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUser.id;
            const dateLabel = formatDateLabel(msg.created_at);
            const showDate = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            const bubbleClasses = isMine
              ? isLight
                ? "bg-[#d9fdd3] text-zinc-900 rounded-tr-xs"
                : "bg-[#005c4b] text-zinc-100 rounded-tr-xs"
              : isLight
              ? "bg-white text-zinc-900 rounded-tl-xs"
              : "bg-[#202c33] text-zinc-100 rounded-tl-xs";

            return (
              <div key={msg.id}>
                {showDate && (
                  <div className="my-3 flex justify-center">
                    <span
                      className={`rounded-lg px-3 py-1 text-[11px] shadow-sm ${
                        isLight
                          ? "bg-white/90 text-zinc-600"
                          : "bg-[#182229] text-zinc-300"
                      }`}
                    >
                      {dateLabel}
                    </span>
                  </div>
                )}
                <div
                  className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-xs sm:max-w-md rounded-xl px-3 py-2 text-sm shadow-sm ${bubbleClasses}`}
                  >
                    {msg.image_url &&
                      (isImageUrl(msg.image_url) ? (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(msg.image_url)}
                          className="block mb-1.5 text-left focus:outline-none"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={msg.image_url}
                            alt="Shared image"
                            className="max-h-64 w-auto rounded-lg object-cover hover:opacity-90 transition cursor-zoom-in"
                          />
                        </button>
                      ) : (
                        <a
                          href={msg.image_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className={`mb-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition ${
                            isLight
                              ? "bg-black/5 hover:bg-black/10"
                              : "bg-black/25 hover:bg-black/40"
                          }`}
                        >
                          <span className="text-lg">📄</span>
                          <span className="flex-1 truncate font-medium">
                            {getAttachmentName(msg.image_url)}
                          </span>
                          <span className="shrink-0 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Download
                          </span>
                        </a>
                      ))}
                    {msg.content && (
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {msg.content}
                      </p>
                    )}
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        isLight ? "text-zinc-500" : "text-zinc-300/75"
                      }`}
                    >
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {isMine && (
                        <span className="text-sky-500 dark:text-sky-300">
                          ✓✓
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Image Lightbox Modal */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-4xl flex flex-col items-center gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Full size"
              className="max-h-[80vh] w-auto rounded-lg object-contain shadow-2xl"
            />
            <div className="flex gap-3">
              <a
                href={lightboxUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Open / Download
              </a>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="rounded-lg bg-zinc-700 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-600"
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
