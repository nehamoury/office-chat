"use client";

import { useState } from "react";
import {
  Bookmark,
  Search,
  SlidersHorizontal,
  SquarePen,
  UsersRound,
  X,
} from "lucide-react";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import {
  getSupabaseClient,
  type ChatTarget,
  type Group,
  type Message,
  type Profile,
} from "@/lib/supabase";

interface ChatSidebarProps {
  currentUser: Profile;
  users: Profile[];
  groups: Group[];
  selectedTarget: ChatTarget | null;
  filterMode: "all" | "contacts" | "groups";
  onlineUserIds: Set<string>;
  unreadCounts: Record<string, number>;
  lastMessages: Record<string, Message>;
  theme: "dark" | "light";
  onSelectTarget: (target: ChatTarget) => void;
  onOpenAdvancedSearch: () => void;
  onGroupCreated: (group: Group) => void;
}

function formatContactLabel(contact: string | null): string {
  if (!contact) return "Tap to start chatting";
  if (/^\d{10,15}$/.test(contact)) return contact;
  return contact;
}

function formatPreview(msg: Message | undefined, fallback: string): string {
  if (!msg) return fallback;
  if (msg.is_deleted) return "Message deleted";
  if (msg.audio_url) return "Voice message";
  if (msg.image_url) {
    const label = isImageUrl(msg.image_url)
      ? "Photo"
      : getAttachmentName(msg.image_url);
    return msg.content ? `${label} · ${msg.content}` : label;
  }
  return msg.content || fallback;
}

export default function ChatSidebar({
  currentUser,
  users,
  groups,
  selectedTarget,
  filterMode,
  onlineUserIds,
  unreadCounts,
  lastMessages,
  theme,
  onSelectTarget,
  onOpenAdvancedSearch,
  onGroupCreated,
}: ChatSidebarProps) {
  const [search, setSearch] = useState("");
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const isLight = theme === "light";

  function toggleMember(id: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = groupName.trim();
    if (!cleanName) return;

    setCreatingGroup(true);
    setGroupError(null);
    const supabase = getSupabaseClient();

    const { data: created, error } = await supabase
      .from("groups")
      .insert({ name: cleanName, created_by: currentUser.id })
      .select()
      .single();

    if (error) {
      setGroupError(error.message);
      setCreatingGroup(false);
      return;
    }

    if (created) {
      const grp = created as Group;
      const memberIds = Array.from(
        new Set([currentUser.id, ...selectedMemberIds])
      );
      const { error: memErr } = await supabase
        .from("group_members")
        .insert(memberIds.map((uid) => ({ group_id: grp.id, user_id: uid })));

      if (memErr) {
        setGroupError(memErr.message);
        setCreatingGroup(false);
        return;
      }

      onGroupCreated(grp);
      onSelectTarget({ type: "group", group: grp });
      setGroupName("");
      setSelectedMemberIds([]);
      setShowNewGroup(false);
    }

    setCreatingGroup(false);
  }

  const filteredUsers = users
    .filter((u) => u.username.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const timeA = lastMessages[a.id]?.created_at ?? "";
      const timeB = lastMessages[b.id]?.created_at ?? "";
      if (timeA !== timeB) return timeB.localeCompare(timeA);
      return a.username.localeCompare(b.username);
    });

  const filteredGroups = groups.filter((g) =>
    g.name.toLowerCase().includes(search.toLowerCase())
  );

  const showSaved = filterMode === "all";
  const showGroups = filterMode === "all" || filterMode === "groups";
  const showContacts = filterMode === "all" || filterMode === "contacts";

  return (
    <aside
      className={`animate-panel-in flex h-full min-h-0 w-full flex-col overflow-hidden border-r md:w-[340px] ${
        isLight
          ? "border-[#2998FF]/15 bg-white/80 backdrop-blur-xl text-slate-900"
          : "border-[rgba(110,160,255,0.16)] bg-[#0B1B38]/85 backdrop-blur-xl text-[#F4F7FF]"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            {filterMode === "contacts"
              ? "Contacts"
              : filterMode === "groups"
              ? "Groups"
              : "Office Chat"}
          </h1>
          <p
            className={`flex items-center gap-1.5 text-[11px] ${
              isLight ? "text-slate-500" : "text-[#A9BAD6]"
            }`}
          >
            <span>Connect · Collaborate · Grow</span>
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewGroup((p) => !p)}
          title="Create New Group"
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38C8F5] ${
            isLight
              ? "border-[#2998FF]/20 bg-[#EBF4FF] text-[#1A73E8] hover:bg-[#2998FF] hover:text-white"
              : "border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.5)] text-[#F4F7FF] hover:bg-[#2998FF] hover:border-[#2998FF]"
          }`}
        >
          {showNewGroup ? (
            <X className="h-4 w-4" />
          ) : (
            <SquarePen className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Create Group Drawer */}
      {showNewGroup && (
        <form
          onSubmit={handleCreateGroup}
          className={`mx-3 mb-3 rounded-2xl border p-3 space-y-2.5 ${
            isLight
              ? "border-[#2998FF]/20 bg-[#EBF4FF]/70"
              : "border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.45)]"
          }`}
        >
          <p className="text-xs font-semibold">New Group</p>
          <input
            type="text"
            required
            maxLength={40}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group name (e.g. Design Team)"
            className={`w-full rounded-xl border px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-[#2998FF] ${
              isLight
                ? "border-slate-200 bg-white text-slate-900"
                : "border-[rgba(110,160,255,0.2)] bg-[#071329]/70 text-[#F4F7FF] placeholder-[#A9BAD6]/60"
            }`}
          />
          <div className="max-h-28 overflow-y-auto space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
              Select Members
            </p>
            {users.map((u) => (
              <label
                key={u.id}
                className="flex items-center gap-2 text-xs cursor-pointer py-0.5"
              >
                <input
                  type="checkbox"
                  checked={selectedMemberIds.includes(u.id)}
                  onChange={() => toggleMember(u.id)}
                  className="accent-[#2998FF]"
                />
                <span className="truncate">{u.username}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={creatingGroup || !groupName.trim()}
              className="flex-1 rounded-xl bg-gradient-to-r from-[#2998FF] to-[#1A73E8] py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              {creatingGroup ? "Creating..." : "Create Group"}
            </button>
          </div>
          {groupError && (
            <p className="text-[11px] text-rose-400">{groupError}</p>
          )}
        </form>
      )}

      {/* Search Bar */}
      <div className="px-3 pb-3">
        <div
          className={`flex items-center gap-2 rounded-2xl border px-3 py-2 transition focus-within:ring-1 focus-within:ring-[#2998FF] ${
            isLight
              ? "border-slate-200 bg-slate-100/80"
              : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.35)]"
          }`}
        >
          <Search
            className={`h-4 w-4 shrink-0 ${
              isLight ? "text-slate-400" : "text-[#A9BAD6]"
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search messages or contacts..."
            className="w-full bg-transparent text-xs outline-none placeholder:text-[#A9BAD6]/70"
          />
          <button
            type="button"
            onClick={onOpenAdvancedSearch}
            title="Advanced Search & Filters"
            className={`rounded-lg p-1 transition ${
              isLight
                ? "text-slate-500 hover:bg-white hover:text-[#2998FF]"
                : "text-[#A9BAD6] hover:bg-[rgba(41,152,255,0.2)] hover:text-[#38C8F5]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Conversation Cards */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1.5">
        {/* Saved Messages */}
        {showSaved && (
          <button
            type="button"
            onClick={() => onSelectTarget({ type: "user", user: currentUser })}
            className={`w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-150 ${
              selectedTarget?.type === "user" &&
              selectedTarget.user.id === currentUser.id
                ? isLight
                  ? "bg-[#EBF4FF] border border-[#2998FF]/40 shadow-sm"
                  : "bg-[rgba(41,152,255,0.2)] border border-[rgba(56,200,245,0.35)] shadow-[0_0_20px_rgba(41,152,255,0.15)]"
                : isLight
                ? "border border-transparent hover:bg-slate-100/80"
                : "border border-transparent hover:bg-[rgba(25,55,105,0.35)]"
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#38C8F5] to-[#2998FF] text-white shadow-sm">
              <Bookmark className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold">
                  Saved Messages (You)
                </p>
                <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#38C8F5]" />
              </div>
              <p
                className={`truncate text-xs mt-0.5 ${
                  isLight ? "text-slate-500" : "text-[#A9BAD6]"
                }`}
              >
                Personal notes, files &amp; more
              </p>
            </div>
          </button>
        )}

        {/* Group Conversations */}
        {showGroups &&
          filteredGroups.map((group) => {
            const isActive =
              selectedTarget?.type === "group" &&
              selectedTarget.group.id === group.id;
            const unread = unreadCounts[group.id] ?? 0;
            const lastMsg = lastMessages[group.id];

            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectTarget({ type: "group", group })}
                className={`w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-150 ${
                  isActive
                    ? isLight
                      ? "bg-[#EBF4FF] border border-[#2998FF]/40 shadow-sm"
                      : "bg-[rgba(41,152,255,0.2)] border border-[rgba(56,200,245,0.35)] shadow-[0_0_20px_rgba(41,152,255,0.15)]"
                    : isLight
                    ? "border border-transparent hover:bg-slate-100/80"
                    : "border border-transparent hover:bg-[rgba(25,55,105,0.35)]"
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
                  <UsersRound className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">
                      {group.name}
                    </p>
                    {lastMsg && (
                      <span
                        className={`shrink-0 text-[10px] ${
                          unread > 0
                            ? "text-[#38C8F5] font-semibold"
                            : isLight
                            ? "text-slate-400"
                            : "text-[#A9BAD6]/80"
                        }`}
                      >
                        {new Date(lastMsg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`truncate text-xs ${
                        isLight ? "text-slate-500" : "text-[#A9BAD6]"
                      }`}
                    >
                      {formatPreview(lastMsg, "Group conversation")}
                    </p>
                    {unread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#2998FF] px-1.5 text-[10px] font-bold text-white">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

        {/* Individual Conversations */}
        {showContacts &&
          filteredUsers.map((user) => {
            const isActive =
              selectedTarget?.type === "user" &&
              selectedTarget.user.id === user.id;
            const isOnline = onlineUserIds.has(user.id);
            const unread = unreadCounts[user.id] ?? 0;
            const lastMsg = lastMessages[user.id];

            return (
              <button
                key={user.id}
                type="button"
                onClick={() => onSelectTarget({ type: "user", user })}
                className={`w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all duration-150 ${
                  isActive
                    ? isLight
                      ? "bg-[#EBF4FF] border border-[#2998FF]/40 shadow-sm"
                      : "bg-[rgba(41,152,255,0.2)] border border-[rgba(56,200,245,0.35)] shadow-[0_0_20px_rgba(41,152,255,0.15)]"
                    : isLight
                    ? "border border-transparent hover:bg-slate-100/80"
                    : "border border-transparent hover:bg-[rgba(25,55,105,0.35)]"
                }`}
              >
                <div
                  style={{ backgroundColor: user.avatar_color || "#2998FF" }}
                  className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm"
                >
                  {user.username.charAt(0).toUpperCase()}
                  {isOnline && (
                    <span
                      className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 bg-emerald-400 ${
                        isLight ? "border-white" : "border-[#0B1B38]"
                      }`}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">
                      {user.username}
                    </p>
                    {lastMsg && (
                      <span
                        className={`shrink-0 text-[10px] ${
                          unread > 0
                            ? "text-[#38C8F5] font-semibold"
                            : isLight
                            ? "text-slate-400"
                            : "text-[#A9BAD6]/80"
                        }`}
                      >
                        {new Date(lastMsg.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`truncate text-xs ${
                        isLight ? "text-slate-500" : "text-[#A9BAD6]"
                      }`}
                    >
                      {formatPreview(
                        lastMsg,
                        user.bio || formatContactLabel(user.email)
                      )}
                    </p>
                    {unread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#2998FF] px-1.5 text-[10px] font-bold text-white">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

        {filterMode === "groups" && filteredGroups.length === 0 && (
          <div className="px-3 py-8 text-center text-xs text-[#A9BAD6]">
            No groups yet. Click the compose icon above to create one!
          </div>
        )}
      </div>
    </aside>
  );
}
