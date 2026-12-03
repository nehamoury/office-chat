"use client";

import { useState } from "react";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import type { Message, Profile } from "@/lib/supabase";

interface ChatSidebarProps {
  currentUser: Profile;
  users: Profile[];
  selectedUser: Profile | null;
  onlineUserIds: Set<string>;
  unreadCounts: Record<string, number>;
  lastMessages: Record<string, Message>;
  soundEnabled: boolean;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectUser: (user: Profile) => void;
  onSignOut: () => void;
}

function formatContactLabel(contact: string | null): string {
  if (!contact) return "Tap to chat";
  if (/^\d{10,15}$/.test(contact)) return `📱 ${contact}`;
  return contact;
}

export default function ChatSidebar({
  currentUser,
  users,
  selectedUser,
  onlineUserIds,
  unreadCounts,
  lastMessages,
  soundEnabled,
  theme,
  onToggleTheme,
  onToggleSound,
  onSelectUser,
  onSignOut,
}: ChatSidebarProps) {
  const [search, setSearch] = useState("");
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );

  const isLight = theme === "light";

  async function requestDesktopNotif() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  }

  const filtered = users
    .filter((u) => u.username.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const timeA = lastMessages[a.id]?.created_at ?? "";
      const timeB = lastMessages[b.id]?.created_at ?? "";
      if (timeA !== timeB) return timeB.localeCompare(timeA);
      return a.username.localeCompare(b.username);
    });

  return (
    <aside
      className={`flex h-full w-full flex-col border-r md:w-85 ${
        isLight
          ? "border-zinc-200 bg-white text-zinc-900"
          : "border-zinc-800 bg-[#111b21] text-zinc-100"
      }`}
    >
      {/* Top Profile Header */}
      <div
        className={`flex items-center justify-between px-4 py-3 ${
          isLight ? "bg-[#f0f2f5]" : "bg-[#202c33]"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
            {currentUser.username.charAt(0).toUpperCase()}
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 bg-emerald-400 ${
                isLight ? "border-[#f0f2f5]" : "border-[#202c33]"
              }`}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-sm">
              {currentUser.username}
            </p>
            <p className="text-[11px] text-emerald-500">Online</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {notifPerm === "default" && (
            <button
              type="button"
              onClick={requestDesktopNotif}
              title="Enable desktop notifications"
              className="rounded-lg bg-emerald-600/20 px-2 py-1.5 text-xs text-emerald-600 dark:text-emerald-300 hover:bg-emerald-600/30 transition"
            >
              🔔
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            title={isLight ? "Switch to Dark theme" : "Switch to Light theme"}
            className={`rounded-lg px-2.5 py-1.5 text-xs transition ${
              isLight
                ? "bg-zinc-200 text-zinc-800 hover:bg-zinc-300"
                : "bg-zinc-700/60 text-zinc-100 hover:bg-zinc-600"
            }`}
          >
            {isLight ? "🌙" : "☀️"}
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? "Mute sound" : "Unmute sound"}
            className={`rounded-lg px-2.5 py-1.5 text-xs transition ${
              isLight
                ? "bg-zinc-200 text-zinc-800 hover:bg-zinc-300"
                : "bg-zinc-700/60 text-zinc-100 hover:bg-zinc-600"
            }`}
          >
            {soundEnabled ? "🔊" : "🔇"}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              isLight
                ? "bg-zinc-200 text-zinc-800 hover:bg-zinc-300"
                : "bg-zinc-700/70 text-zinc-200 hover:bg-zinc-600"
            }`}
          >
            Logout
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div
        className={`p-2.5 border-b ${
          isLight ? "border-zinc-200" : "border-zinc-800/80"
        }`}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search or start new chat"
          className={`w-full rounded-lg px-3.5 py-2 text-xs outline-none focus:ring-1 focus:ring-emerald-500 ${
            isLight
              ? "bg-[#f0f2f5] text-zinc-900 placeholder-zinc-500"
              : "bg-[#202c33] text-zinc-100 placeholder-zinc-400"
          }`}
        />
      </div>

      {/* Chat List */}
      <div
        className={`flex-1 overflow-y-auto divide-y ${
          isLight ? "divide-zinc-100" : "divide-zinc-800/60"
        }`}
      >
        {/* Saved Messages */}
        <button
          type="button"
          onClick={() => onSelectUser(currentUser)}
          className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
            selectedUser?.id === currentUser.id
              ? isLight
                ? "bg-[#f0f2f5]"
                : "bg-[#2a3942]"
              : isLight
              ? "hover:bg-zinc-50"
              : "hover:bg-[#202c33]"
          }`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-600 text-sm font-bold text-white">
            ★
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-sm">
              Saved Messages (You)
            </p>
            <p
              className={`truncate text-xs ${
                isLight ? "text-zinc-500" : "text-zinc-400"
              }`}
            >
              Personal notes, images &amp; files
            </p>
          </div>
        </button>

        {/* Other Users */}
        {filtered.map((user) => {
          const isActive = selectedUser?.id === user.id;
          const isOnline = onlineUserIds.has(user.id);
          const unread = unreadCounts[user.id] ?? 0;
          const lastMsg = lastMessages[user.id];

          let previewText = formatContactLabel(user.email);
          if (lastMsg) {
            if (lastMsg.image_url) {
              const label = isImageUrl(lastMsg.image_url)
                ? "📷 Photo"
                : `📎 ${getAttachmentName(lastMsg.image_url)}`;
              previewText = lastMsg.content
                ? `${label} · ${lastMsg.content}`
                : label;
            } else if (lastMsg.content) {
              previewText = lastMsg.content;
            }
          }

          return (
            <button
              key={user.id}
              type="button"
              onClick={() => onSelectUser(user)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                isActive
                  ? isLight
                    ? "bg-[#f0f2f5]"
                    : "bg-[#2a3942]"
                  : isLight
                  ? "hover:bg-zinc-50"
                  : "hover:bg-[#202c33]"
              }`}
            >
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                {user.username.charAt(0).toUpperCase()}
                {isOnline && (
                  <span
                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 bg-emerald-400 ${
                      isLight ? "border-white" : "border-[#111b21]"
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-medium text-sm">
                    {user.username}
                  </p>
                  {lastMsg && (
                    <span
                      className={`shrink-0 text-[10px] ${
                        unread > 0
                          ? "text-emerald-500 font-semibold"
                          : isLight
                          ? "text-zinc-500"
                          : "text-zinc-400"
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
                      isLight ? "text-zinc-500" : "text-zinc-400"
                    }`}
                  >
                    {previewText}
                  </p>
                  {unread > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}

        {users.length === 0 && (
          <div
            className={`p-4 text-xs leading-relaxed ${
              isLight ? "text-zinc-500" : "text-zinc-400"
            }`}
          >
            Abhi aur koi user nahi hai. Doosre account se test karne ke liye
            Incognito window me naya account banayein!
          </div>
        )}
      </div>
    </aside>
  );
}
