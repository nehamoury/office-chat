"use client";

import { useRef, useState } from "react";
import {
  Image as ImageIcon,
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  X,
} from "lucide-react";
import AttachmentIcon from "@/components/AttachmentIcon";
import {
  ALLOWED_TYPES_LABEL,
  FILE_ACCEPT,
  MAX_FILE_BYTES,
  MAX_FILE_LABEL,
  formatFileSize,
  getAttachmentKind,
  getAttachmentName,
  isAllowedFile,
  sanitizeFileName,
} from "@/lib/attachments";
import { getSupabaseClient, type ChatTarget, type Message } from "@/lib/supabase";

interface MessageInputProps {
  currentUserId: string;
  target: ChatTarget;
  replyTo: Message | null;
  replySenderName: string;
  theme: "dark" | "light";
  onCancelReply: () => void;
  onTyping?: () => void;
}

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🙏", "🔥", "✅", "🎉", "👌", "😊", "🙌"];

export default function MessageInput({
  currentUserId,
  target,
  replyTo,
  replySenderName,
  theme,
  onCancelReply,
  onTyping,
}: MessageInputProps) {
  const isLight = theme === "light";
  const [text, setText] = useState("");
  const [selectedFile, setSelectedFileState] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  function handleSelectFile(file: File) {
    if (!isAllowedFile(file.name, file.type)) {
      setError(`Unsupported file type. ${ALLOWED_TYPES_LABEL}`);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`File size must be under ${MAX_FILE_LABEL}.`);
      return;
    }

    const kind = getAttachmentKind(file.name, file.type);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setError(null);
    setSelectedFileState(file);
    setPreviewUrl(
      kind === "image" || kind === "video" || kind === "audio"
        ? URL.createObjectURL(file)
        : null
    );
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleSelectFile(file);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectFile(file);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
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
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  function resizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }

  function handleTextChange(value: string) {
    setText(value);
    requestAnimationFrame(resizeTextarea);
    if (onTyping && value.trim()) {
      const now = Date.now();
      if (now - lastTypingSentRef.current > 1500) {
        lastTypingSentRef.current = now;
        onTyping();
      }
    }
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) return;

        setSending(true);
        try {
          const supabase = getSupabaseClient();
          const path = `${currentUserId}/voice-${Date.now()}.webm`;
          const { error: uploadErr } = await supabase.storage
            .from("chat-images")
            .upload(path, blob, { contentType: "audio/webm" });
          if (uploadErr) throw uploadErr;

          const { data: urlData } = supabase.storage
            .from("chat-images")
            .getPublicUrl(path);

          const payload = {
            sender_id: currentUserId,
            receiver_id: target.type === "user" ? target.user.id : null,
            group_id: target.type === "group" ? target.group.id : null,
            audio_url: urlData.publicUrl,
            reply_to_id: replyTo?.id ?? null,
          };

          const { error: insertErr } = await supabase
            .from("messages")
            .insert(payload);
          if (insertErr) throw insertErr;
          onCancelReply();
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Failed to send voice note"
          );
        } finally {
          setSending(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  }

  async function submitMessage() {
    const trimmed = text.trim();
    if (!trimmed && !selectedFile) return;

    setSending(true);
    setError(null);
    setShowEmojis(false);
    const supabase = getSupabaseClient();

    try {
      let uploadedFileUrl: string | null = null;

      if (selectedFile) {
        const safeName = sanitizeFileName(selectedFile.name);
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

      const payload: Record<string, string | null> = {
        sender_id: currentUserId,
        content: trimmed || null,
        image_url: uploadedFileUrl,
      };
      if (target.type === "group") {
        payload.group_id = target.group.id;
      } else {
        payload.receiver_id = target.user.id;
      }
      if (replyTo) {
        payload.reply_to_id = replyTo.id;
      }

      const { error: insertError } = await supabase
        .from("messages")
        .insert(payload);

      if (insertError) throw insertError;

      setText("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      clearAttachment();
      onCancelReply();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitMessage();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  }

  const iconBtnClass = `flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-150 active:scale-95 ${
    isLight
      ? "border-slate-200 bg-white text-slate-600 hover:border-[#2998FF] hover:text-[#2998FF]"
      : "border-[rgba(110,160,255,0.18)] bg-[rgba(25,55,105,0.45)] text-[#A9BAD6] hover:border-[#2998FF]/50 hover:text-white"
  }`;

  const selectedKind = selectedFile
    ? getAttachmentKind(selectedFile.name, selectedFile.type)
    : null;

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative z-20 shrink-0 border-t px-4 py-3 transition-shadow ${
        isLight
          ? "glass-panel-light text-slate-900"
          : "glass-panel text-[#F4F7FF]"
      } ${isDragging ? "ring-2 ring-inset ring-[#2998FF]" : ""}`}
    >
      {error && <p className="mb-2 text-xs text-rose-400">{error}</p>}

      {isDragging && !selectedFile && (
        <p className="mb-2 text-xs font-medium text-[#38C8F5]">
          Drop the file to attach it (up to {MAX_FILE_LABEL})
        </p>
      )}

      {replyTo && (
        <div
          className={`mb-2.5 flex items-center justify-between gap-2 rounded-xl border-l-4 border-[#2998FF] px-3 py-2 text-xs ${
            isLight
              ? "bg-white/90 text-slate-700"
              : "bg-[rgba(25,55,105,0.5)] text-[#F4F7FF]"
          }`}
        >
          <div className="min-w-0">
            <p className="font-semibold text-[#38C8F5]">
              Replying to {replySenderName}
            </p>
            <p className="truncate opacity-80">
              {replyTo.content ||
                (replyTo.audio_url
                  ? "Voice message"
                  : replyTo.image_url
                  ? getAttachmentName(replyTo.image_url)
                  : "")}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="text-[#A9BAD6] hover:text-rose-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {showEmojis && (
        <div
          className={`mb-2.5 flex flex-wrap gap-1.5 rounded-2xl border p-2 ${
            isLight
              ? "border-slate-200 bg-white"
              : "border-[rgba(110,160,255,0.2)] bg-[#0B1B38]"
          }`}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setText((prev) => prev + emoji)}
              className="rounded-lg px-2 py-1 text-lg hover:bg-[#2998FF]/20 transition"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {selectedFile && (
        <div
          className={`mb-2.5 flex items-center gap-3 rounded-2xl border p-2.5 ${
            isLight
              ? "border-slate-200 bg-white"
              : "border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.45)]"
          }`}
        >
          {previewUrl && selectedKind === "image" ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={previewUrl}
              alt="Preview"
              className="h-12 w-12 rounded-xl object-cover"
            />
          ) : previewUrl && selectedKind === "video" ? (
            <video
              src={previewUrl}
              muted
              className="h-12 w-12 rounded-xl object-cover"
            />
          ) : previewUrl && selectedKind === "audio" ? (
            <audio controls src={previewUrl} className="h-8 max-w-40" />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2998FF]/20 text-[#38C8F5]">
              <AttachmentIcon kind={selectedKind ?? "file"} className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{selectedFile.name}</p>
            <p className="text-[11px] text-[#A9BAD6]">
              {formatFileSize(selectedFile.size)}
              {selectedKind && ` · ${selectedKind}`}
            </p>
          </div>
          <button
            type="button"
            onClick={clearAttachment}
            className="text-xs font-medium text-rose-400 hover:underline"
          >
            Remove
          </button>
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => setShowEmojis((prev) => !prev)}
          className={iconBtnClass}
          title="Emoji picker"
        >
          <Smile className="h-4 w-4 text-amber-400" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_ACCEPT}
          onChange={handleFileChange}
          className="hidden"
          id="chat-doc-upload"
        />
        <label
          htmlFor="chat-doc-upload"
          className={`${iconBtnClass} cursor-pointer`}
          title={`Attach file — ${ALLOWED_TYPES_LABEL}`}
        >
          <Paperclip className="h-4 w-4" />
        </label>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          id="chat-img-upload"
        />
        <label
          htmlFor="chat-img-upload"
          className={`${iconBtnClass} cursor-pointer`}
          title="Attach image"
        >
          <ImageIcon className="h-4 w-4" />
        </label>

        <button
          type="button"
          onClick={toggleRecording}
          disabled={sending}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-150 ${
            recording
              ? "border-rose-500 bg-rose-600 text-white animate-pulse"
              : iconBtnClass
          }`}
          title={recording ? "Stop & send voice note" : "Record voice message"}
        >
          {recording ? (
            <Square className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          maxLength={2000}
          placeholder={
            recording ? "Recording voice message..." : "Type a message..."
          }
          disabled={sending || recording}
          className={`max-h-36 min-h-[38px] flex-1 resize-none overflow-y-auto rounded-2xl border px-4 py-2 text-sm outline-none transition focus:ring-1 focus:ring-[#2998FF] ${
            isLight
              ? "border-slate-200 bg-white text-slate-900 placeholder-slate-400"
              : "border-[rgba(110,160,255,0.16)] bg-[rgba(25,55,105,0.35)] text-[#F4F7FF] placeholder-[#A9BAD6]/70"
          }`}
        />

        <button
          type="submit"
          disabled={sending || recording || (!text.trim() && !selectedFile)}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2998FF] to-[#1A73E8] text-white shadow-[0_4px_16px_rgba(41,152,255,0.45)] transition-all duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:shadow-none disabled:hover:scale-100"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
