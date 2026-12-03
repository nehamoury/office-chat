"use client";

import { useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";

interface MessageInputProps {
  currentUserId: string;
  receiverId: string;
  theme: "dark" | "light";
  onTyping?: () => void;
}

const QUICK_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🙏",
  "🔥",
  "✅",
  "🎉",
  "👌",
  "😊",
  "🙌",
];

const ALLOWED_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "zip",
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MessageInput({
  currentUserId,
  receiverId,
  theme,
  onTyping,
}: MessageInputProps) {
  const isLight = theme === "light";
  const [text, setText] = useState("");
  const [selectedFile, setSelectedFileState] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  function handleSelectFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      setError(
        "Allowed: PNG, JPG, WEBP, GIF, PDF, DOC/X, XLS/X, PPT/X, TXT, CSV, ZIP."
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("File size must be under 10 MB.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setError(null);
    setSelectedFileState(file);
    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleSelectFile(file);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleSelectFile(file);
          return;
        }
      }
    }
  }

  function clearAttachment() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFileState(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleTextChange(value: string) {
    setText(value);
    if (onTyping && value.trim()) {
      const now = Date.now();
      if (now - lastTypingSentRef.current > 1500) {
        lastTypingSentRef.current = now;
        onTyping();
      }
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !selectedFile) return;

    setSending(true);
    setError(null);
    setShowEmojis(false);
    const supabase = getSupabaseClient();

    try {
      let uploadedFileUrl: string | null = null;

      if (selectedFile) {
        const safeName =
          selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_") || "file";
        const filePath = `${currentUserId}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("chat-images")
          .upload(filePath, selectedFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from("chat-images")
          .getPublicUrl(filePath);

        uploadedFileUrl = urlData.publicUrl;
      }

      const { error: insertError } = await supabase.from("messages").insert({
        sender_id: currentUserId,
        receiver_id: receiverId,
        content: trimmed || null,
        image_url: uploadedFileUrl,
      });

      if (insertError) throw insertError;

      setText("");
      clearAttachment();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className={`relative border-t px-4 py-3 ${
        isLight
          ? "border-zinc-200 bg-[#f0f2f5]"
          : "border-zinc-800 bg-[#202c33]"
      }`}
    >
      {error && <p className="mb-2 text-xs text-red-500">{error}</p>}

      {showEmojis && (
        <div
          className={`mb-2.5 flex flex-wrap gap-1.5 rounded-lg border p-2 ${
            isLight
              ? "border-zinc-200 bg-white"
              : "border-zinc-700 bg-[#111b21]"
          }`}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setText((prev) => prev + emoji)}
              className={`rounded px-2 py-1 text-lg transition ${
                isLight ? "hover:bg-zinc-100" : "hover:bg-[#2a3942]"
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {selectedFile && (
        <div
          className={`mb-2.5 flex items-center gap-3 rounded-lg border p-2 ${
            isLight
              ? "border-zinc-200 bg-white"
              : "border-zinc-700 bg-[#111b21]"
          }`}
        >
          {previewUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={previewUrl}
              alt="Preview"
              className="h-14 w-14 rounded object-cover"
            />
          ) : (
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xl ${
                isLight ? "bg-zinc-100" : "bg-[#2a3942]"
              }`}
            >
              📄
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p
              className={`truncate text-xs font-medium ${
                isLight ? "text-zinc-800" : "text-zinc-200"
              }`}
            >
              {selectedFile.name}
            </p>
            <p className="text-[11px] text-zinc-400">
              {formatFileSize(selectedFile.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={clearAttachment}
            className="text-xs font-medium text-red-500 hover:underline"
          >
            Remove
          </button>
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowEmojis((prev) => !prev)}
          className={`rounded-lg px-3 py-2.5 text-sm transition ${
            isLight
              ? "bg-white hover:bg-zinc-100 border border-zinc-200"
              : "bg-[#2a3942] hover:bg-zinc-700"
          }`}
          title="Emojis"
        >
          😊
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          onChange={handleFileChange}
          className="hidden"
          id="chat-file-upload"
        />
        <label
          htmlFor="chat-file-upload"
          className={`cursor-pointer rounded-lg px-3 py-2.5 text-xs font-medium transition whitespace-nowrap ${
            isLight
              ? "bg-white text-zinc-700 hover:bg-zinc-100 border border-zinc-200"
              : "bg-[#2a3942] text-zinc-200 hover:bg-zinc-700"
          }`}
          title="Attach image or file (PDF, Word, Excel, ZIP)"
        >
          📎 File / Image
        </label>

        <input
          type="text"
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onPaste={handlePaste}
          maxLength={2000}
          placeholder="Type a message or paste screenshot (Ctrl+V)..."
          disabled={sending}
          className={`flex-1 rounded-lg px-4 py-2.5 text-sm outline-none focus:ring-1 focus:ring-emerald-500 ${
            isLight
              ? "bg-white text-zinc-900 placeholder-zinc-500 border border-zinc-200"
              : "bg-[#2a3942] text-zinc-100 placeholder-zinc-400"
          }`}
        />

        <button
          type="submit"
          disabled={sending || (!text.trim() && !selectedFile)}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40 transition"
        >
          {sending ? "Sending..." : "Send"}
        </button>
      </form>
    </div>
  );
}
