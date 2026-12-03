"use client";

import { useEffect, useState } from "react";
import { Calendar, FileText, Image as ImageIcon, Search, X } from "lucide-react";
import { getAttachmentName, isImageUrl } from "@/lib/attachments";
import {
  getSupabaseClient,
  type ChatTarget,
  type Group,
  type Message,
  type Profile,
} from "@/lib/supabase";

interface AdvancedSearchPanelProps {
  currentUser: Profile;
  users: Profile[];
  groups: Group[];
  theme: "dark" | "light";
  onSelectTarget: (target: ChatTarget) => void;
}

type FilterType = "all" | "messages" | "employees" | "files";

export default function AdvancedSearchPanel({
  currentUser,
  users,
  groups,
  theme,
  onSelectTarget,
}: AdvancedSearchPanelProps) {
  const isLight = theme === "light";
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState<FilterType>("all");
  const [dateFilter, setDateFilter] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseClient();
    let active = true;

    async function searchMessages() {
      if (filterType === "employees") return;
      setLoading(true);
      let req = supabase
        .from("messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(80);

      if (filterType === "files") {
        req = req.not("image_url", "is", null);
      }

      if (dateFilter) {
        req = req
          .gte("created_at", `${dateFilter}T00:00:00.000Z`)
          .lte("created_at", `${dateFilter}T23:59:59.999Z`);
      }

      const { data } = await req;
      if (!active) return;
      setMessages((data as Message[] | null) ?? []);
      setLoading(false);
    }

    searchMessages();
    return () => {
      active = false;
    };
  }, [filterType, dateFilter]);

  const lowerQ = query.trim().toLowerCase();

  const matchedEmployees =
    filterType === "all" || filterType === "employees"
      ? users.filter(
          (u) =>
            u.username.toLowerCase().includes(lowerQ) ||
            (u.email ?? "").toLowerCase().includes(lowerQ) ||
            (u.bio ?? "").toLowerCase().includes(lowerQ)
        )
      : [];

  const matchedMessages =
    filterType === "employees"
      ? []
      : messages.filter((m) => {
          if (m.is_deleted) return false;
          if (!lowerQ) return true;
          const contentMatch = (m.content ?? "").toLowerCase().includes(lowerQ);
          const fileMatch = m.image_url
            ? getAttachmentName(m.image_url).toLowerCase().includes(lowerQ)
            : false;
          return contentMatch || fileMatch;
        });

  function openMessageTarget(msg: Message) {
    if (msg.group_id) {
      const grp = groups.find((g) => g.id === msg.group_id);
      if (grp) onSelectTarget({ type: "group", group: grp });
      return;
    }
    const otherId =
      msg.sender_id === currentUser.id ? msg.receiver_id : msg.sender_id;
    if (otherId === currentUser.id) {
      onSelectTarget({ type: "user", user: currentUser });
      return;
    }
    const found = users.find((u) => u.id === otherId);
    if (found) onSelectTarget({ type: "user", user: found });
  }

  function getSenderName(senderId: string): string {
    if (senderId === currentUser.id) return "You";
    return users.find((u) => u.id === senderId)?.username ?? "User";
  }

  return (
    <div
      className={`animate-panel-in flex h-full min-h-0 w-full flex-col overflow-hidden border-r md:w-[340px] ${
        isLight
          ? "border-[#2998FF]/15 bg-white/80 backdrop-blur-xl text-slate-900"
          : "border-[rgba(110,160,255,0.16)] bg-[#0B1B38]/85 backdrop-blur-xl text-[#F4F7FF]"
      }`}
    >
      <div className="px-4 pt-4 pb-3 border-b border-[rgba(110,160,255,0.14)]">
        <h2 className="text-lg font-bold">Advanced Search</h2>
        <p className={`text-xs ${isLight ? "text-slate-500" : "text-[#A9BAD6]"}`}>
          Filter by messages, employees, files &amp; date
        </p>
      </div>

      <div className="p-3 space-y-2.5 border-b border-[rgba(110,160,255,0.14)]">
        <div
          className={`flex items-center gap-2 rounded-2xl border px-3 py-2 focus-within:ring-1 focus-within:ring-[#2998FF] ${
            isLight
              ? "border-slate-200 bg-slate-100/80"
              : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.35)]"
          }`}
        >
          <Search className="h-4 w-4 text-[#A9BAD6]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Keyword, name, or filename..."
            className="w-full bg-transparent text-xs outline-none placeholder:text-[#A9BAD6]/70"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["all", "messages", "employees", "files"] as FilterType[]).map(
            (t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-medium capitalize transition ${
                  filterType === t
                    ? "bg-[#2998FF] text-white shadow-sm"
                    : isLight
                    ? "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    : "bg-[rgba(25,55,105,0.45)] text-[#A9BAD6] hover:text-white"
                }`}
              >
                {t}
              </button>
            )
          )}
        </div>

        <div
          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
            isLight
              ? "border-slate-200 bg-slate-50"
              : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.3)]"
          }`}
        >
          <Calendar className="h-3.5 w-3.5 text-[#A9BAD6]" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="flex-1 bg-transparent text-xs outline-none"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter("")}
              className="text-[#A9BAD6] hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {matchedEmployees.length > 0 && (
          <div>
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#A9BAD6]">
              Employees ({matchedEmployees.length})
            </p>
            {matchedEmployees.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectTarget({ type: "user", user: u })}
                className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                  isLight
                    ? "hover:bg-slate-100"
                    : "hover:bg-[rgba(25,55,105,0.45)]"
                }`}
              >
                <span
                  style={{ backgroundColor: u.avatar_color || "#2998FF" }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-white"
                >
                  {u.username.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{u.username}</p>
                  <p className="truncate text-[10px] text-[#A9BAD6]">
                    {u.bio || u.email}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {filterType !== "employees" && (
          <div>
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#A9BAD6]">
              {filterType === "files" ? "Files & Images" : "Messages"} (
              {matchedMessages.length})
            </p>
            {loading ? (
              <p className="px-2 py-3 text-xs text-[#A9BAD6]">Searching...</p>
            ) : matchedMessages.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[#A9BAD6]">
                No matching results.
              </p>
            ) : (
              matchedMessages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openMessageTarget(m)}
                  className={`w-full rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    isLight
                      ? "hover:bg-slate-100"
                      : "hover:bg-[rgba(25,55,105,0.45)]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-[#A9BAD6]">
                    <span className="font-semibold text-[#38C8F5]">
                      {getSenderName(m.sender_id)}
                    </span>
                    <span>{new Date(m.created_at).toLocaleDateString()}</span>
                  </div>
                  {m.image_url && (
                    <p className="mt-1 flex items-center gap-1.5 truncate font-medium">
                      {isImageUrl(m.image_url) ? (
                        <ImageIcon className="h-3.5 w-3.5 text-[#2998FF]" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-[#38C8F5]" />
                      )}
                      <span className="truncate">
                        {isImageUrl(m.image_url)
                          ? "Image"
                          : getAttachmentName(m.image_url)}
                      </span>
                    </p>
                  )}
                  {m.content && (
                    <p className="mt-0.5 truncate opacity-90">{m.content}</p>
                  )}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
