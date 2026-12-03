"use client";

import {
  MessageSquareMore,
  Moon,
  Settings,
  Sun,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import type { Profile } from "@/lib/supabase";

export type NavTab =
  | "chats"
  | "contacts"
  | "groups"
  | "search"
  | "settings"
  | "profile";

interface LeftNavRailProps {
  currentUser: Profile;
  activeTab: NavTab;
  totalUnread: number;
  theme: "dark" | "light";
  onChangeTab: (tab: NavTab) => void;
  onToggleTheme: () => void;
}

export default function LeftNavRail({
  currentUser,
  activeTab,
  totalUnread,
  theme,
  onChangeTab,
  onToggleTheme,
}: LeftNavRailProps) {
  const isLight = theme === "light";

  const items: Array<{
    tab: NavTab;
    label: string;
    icon: typeof MessageSquareMore;
    badge?: number;
  }> = [
    {
      tab: "chats",
      label: "Chats",
      icon: MessageSquareMore,
      badge: totalUnread,
    },
    { tab: "contacts", label: "Contacts", icon: Users },
    { tab: "groups", label: "Groups", icon: UsersRound },
    { tab: "settings", label: "Settings", icon: Settings },
    { tab: "profile", label: "Profile", icon: User },
  ];

  return (
    <nav
      aria-label="Primary Navigation"
      className={`flex md:h-full w-full md:w-[78px] shrink-0 flex-row md:flex-col items-center justify-between border-t md:border-t-0 md:border-r px-2 py-1.5 md:px-2 md:py-4 transition-colors ${
        isLight
          ? "border-[#2998FF]/15 bg-white/85 backdrop-blur-xl text-slate-700"
          : "border-[rgba(110,160,255,0.16)] bg-[#071329]/90 backdrop-blur-xl text-[#A9BAD6]"
      }`}
    >
      {/* Top Brand Logo (Desktop) */}
      <div className="hidden md:flex flex-col items-center gap-1 mb-2">
        <button
          type="button"
          onClick={() => onChangeTab("chats")}
          title={`Office Chat (${currentUser.username})`}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2998FF] to-[#1A73E8] text-white shadow-[0_0_20px_rgba(41,152,255,0.45)] transition-transform duration-200 hover:scale-105 active:scale-95"
        >
          <MessageSquareMore className="h-5 w-5" strokeWidth={2.2} />
        </button>
      </div>

      {/* Nav Items */}
      <div className="flex flex-1 md:flex-none flex-row md:flex-col items-center justify-around md:justify-start gap-1 md:gap-2 w-full">
        {items.map(({ tab, label, icon: Icon, badge }) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeTab(tab)}
              title={label}
              aria-current={isActive ? "page" : undefined}
              className={`group relative flex flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-2 md:w-14 md:py-2.5 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38C8F5] active:scale-95 ${
                isActive
                  ? "bg-gradient-to-br from-[#2998FF] to-[#1A73E8] text-white shadow-[0_4px_18px_rgba(41,152,255,0.4)]"
                  : isLight
                  ? "text-slate-600 hover:bg-[#2998FF]/10 hover:text-[#1A73E8]"
                  : "text-[#A9BAD6] hover:bg-[rgba(25,55,105,0.45)] hover:text-[#F4F7FF]"
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={2} />
              <span className="text-[10px] font-medium tracking-tight leading-none">
                {label}
              </span>
              {badge && badge > 0 ? (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#38C8F5] px-1 text-[9px] font-bold text-[#071329] shadow-sm">
                  {badge > 99 ? "99+" : badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Bottom Theme Toggle Pill */}
      <button
        type="button"
        onClick={onToggleTheme}
        title={isLight ? "Switch to Dark Navy theme" : "Switch to Light theme"}
        className={`hidden md:flex items-center gap-1 rounded-full border px-2 py-1.5 transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38C8F5] ${
          isLight
            ? "border-[#2998FF]/25 bg-[#EBF4FF] text-[#1A73E8]"
            : "border-[rgba(110,160,255,0.22)] bg-[rgba(25,55,105,0.45)] text-[#F4F7FF]"
        }`}
      >
        <Moon
          className={`h-3.5 w-3.5 transition-opacity ${
            isLight ? "opacity-40" : "text-[#38C8F5]"
          }`}
        />
        <Sun
          className={`h-3.5 w-3.5 transition-opacity ${
            isLight ? "text-amber-500" : "opacity-40"
          }`}
        />
      </button>
    </nav>
  );
}
