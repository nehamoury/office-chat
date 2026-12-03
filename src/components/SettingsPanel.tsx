"use client";

import { useState } from "react";
import { Bell, LogOut, Moon, Sun, Volume2, VolumeX } from "lucide-react";

interface SettingsPanelProps {
  theme: "dark" | "light";
  soundEnabled: boolean;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSignOut: () => void;
}

export default function SettingsPanel({
  theme,
  soundEnabled,
  onToggleTheme,
  onToggleSound,
  onSignOut,
}: SettingsPanelProps) {
  const isLight = theme === "light";
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );

  async function handleEnableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  }

  const cardClass = `flex items-center justify-between rounded-2xl border p-3.5 transition ${
    isLight
      ? "border-slate-200 bg-slate-50/90"
      : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.38)]"
  }`;

  return (
    <div
      className={`animate-panel-in flex h-full min-h-0 w-full flex-col overflow-hidden border-r md:w-[340px] ${
        isLight
          ? "border-[#2998FF]/15 bg-white/80 backdrop-blur-xl text-slate-900"
          : "border-[rgba(110,160,255,0.16)] bg-[#0B1B38]/85 backdrop-blur-xl text-[#F4F7FF]"
      }`}
    >
      <div className="border-b border-[rgba(110,160,255,0.14)] px-4 pt-4 pb-3">
        <h2 className="text-lg font-bold">Settings</h2>
        <p className={`text-xs ${isLight ? "text-slate-500" : "text-[#A9BAD6]"}`}>
          Appearance, notifications &amp; account
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <div className={cardClass}>
          <div className="flex items-center gap-3">
            {isLight ? (
              <Sun className="h-4 w-4 text-amber-500" />
            ) : (
              <Moon className="h-4 w-4 text-[#38C8F5]" />
            )}
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-[#A9BAD6]">
                {isLight ? "Light Mode" : "Dark Navy Glass"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="rounded-xl bg-[#2998FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1A73E8] transition"
          >
            {isLight ? "Dark" : "Light"}
          </button>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3">
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#38C8F5]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#A9BAD6]" />
            )}
            <div>
              <p className="text-sm font-medium">Notification Sound</p>
              <p className="text-xs text-[#A9BAD6]">
                {soundEnabled ? "Chime enabled" : "Muted"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              soundEnabled
                ? "bg-emerald-500 text-white"
                : isLight
                ? "bg-slate-200 text-slate-700"
                : "bg-slate-700 text-slate-200"
            }`}
          >
            {soundEnabled ? "On" : "Off"}
          </button>
        </div>

        <div className={cardClass}>
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-[#2998FF]" />
            <div>
              <p className="text-sm font-medium">Desktop Notifications</p>
              <p className="text-xs text-[#A9BAD6] capitalize">
                Status: {notifPerm}
              </p>
            </div>
          </div>
          {notifPerm !== "granted" && notifPerm !== "unsupported" ? (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="rounded-xl bg-[#2998FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1A73E8] transition"
            >
              Enable
            </button>
          ) : (
            <span className="text-xs font-semibold text-emerald-400">
              {notifPerm === "granted" ? "Allowed" : "N/A"}
            </span>
          )}
        </div>

        <div className="pt-4">
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600/90 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition active:scale-[0.99]"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
}
