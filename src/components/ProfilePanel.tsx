"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { getSupabaseClient, type Profile } from "@/lib/supabase";

interface ProfilePanelProps {
  currentUser: Profile;
  theme: "dark" | "light";
  onProfileUpdated: (updated: Profile) => void;
}

const AVATAR_COLORS = [
  "#2998FF",
  "#38C8F5",
  "#6366F1",
  "#10B981",
  "#EC4899",
  "#F59E0B",
  "#8B5CF6",
];

export default function ProfilePanel({
  currentUser,
  theme,
  onProfileUpdated,
}: ProfilePanelProps) {
  const isLight = theme === "light";
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio ?? "");
  const [avatarColor, setAvatarColor] = useState(
    currentUser.avatar_color || "#2998FF"
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) return;

    setSaving(true);
    setStatus(null);
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from("profiles")
      .update({
        username: trimmed,
        bio: bio.trim(),
        avatar_color: avatarColor,
      })
      .eq("id", currentUser.id)
      .select()
      .single();

    setSaving(false);
    if (error) {
      setStatus(`Error: ${error.message}`);
      return;
    }

    if (data) {
      onProfileUpdated(data as Profile);
      setStatus("Profile saved successfully!");
    }
  }

  return (
    <div
      className={`animate-panel-in flex h-full min-h-0 w-full flex-col overflow-hidden border-r md:w-[340px] ${
        isLight
          ? "border-[#2998FF]/15 bg-white/80 backdrop-blur-xl text-slate-900"
          : "border-[rgba(110,160,255,0.16)] bg-[#0B1B38]/85 backdrop-blur-xl text-[#F4F7FF]"
      }`}
    >
      <div className="border-b border-[rgba(110,160,255,0.14)] px-4 pt-4 pb-3">
        <h2 className="text-lg font-bold">Profile</h2>
        <p className={`text-xs ${isLight ? "text-slate-500" : "text-[#A9BAD6]"}`}>
          Manage your display name, bio &amp; avatar
        </p>
      </div>

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex flex-col items-center gap-3 py-2">
          <div
            style={{ backgroundColor: avatarColor }}
            className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-[0_8px_24px_rgba(41,152,255,0.3)]"
          >
            {(username || currentUser.username).charAt(0).toUpperCase()}
          </div>
          <div className="flex gap-2">
            {AVATAR_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setAvatarColor(color)}
                style={{ backgroundColor: color }}
                className={`flex h-6 w-6 items-center justify-center rounded-full text-white transition ${
                  avatarColor === color
                    ? "ring-2 ring-offset-2 ring-[#38C8F5] scale-110"
                    : "opacity-80 hover:opacity-100"
                }`}
              >
                {avatarColor === color && <Check className="h-3 w-3" />}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#A9BAD6]">
            Display Name
          </label>
          <input
            type="text"
            required
            maxLength={40}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:ring-1 focus:ring-[#2998FF] ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-900"
                : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.35)] text-[#F4F7FF]"
            }`}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#A9BAD6]">
            About / Status
          </label>
          <input
            type="text"
            maxLength={100}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g. Available in office"
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:ring-1 focus:ring-[#2998FF] ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-900"
                : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.35)] text-[#F4F7FF]"
            }`}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5 text-[#A9BAD6]">
            Contact (Email / Phone)
          </label>
          <input
            type="text"
            disabled
            value={currentUser.email ?? "Not set"}
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm opacity-75 ${
              isLight
                ? "border-slate-200 bg-slate-100 text-slate-600"
                : "border-[rgba(110,160,255,0.12)] bg-[#071329]/60 text-[#A9BAD6]"
            }`}
          />
        </div>

        {status && (
          <p
            className={`rounded-xl p-2.5 text-xs ${
              status.startsWith("Error")
                ? "bg-rose-500/15 text-rose-400"
                : "bg-emerald-500/15 text-emerald-400"
            }`}
          >
            {status}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-gradient-to-r from-[#2998FF] to-[#1A73E8] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(41,152,255,0.35)] hover:opacity-95 disabled:opacity-50 transition active:scale-[0.99]"
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}
