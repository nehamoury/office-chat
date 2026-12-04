/**
 * Shared helpers for chat attachments.
 *
 * Uploads go straight from the browser to Supabase Storage, so everything here
 * runs client-side. The same extension rules are mirrored by the storage RLS
 * policies in supabase/schema.sql.
 */

export type AttachmentKind = "image" | "video" | "audio" | "archive" | "file";

const UPLOADABLE_IMAGE_EXTS = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
  "avif",
  "heic",
  "heif",
  "tiff",
  "tif",
];

const VIDEO_EXTS = ["mp4", "webm", "mov", "m4v", "mkv", "avi", "3gp", "ogv"];

const AUDIO_EXTS = [
  "mp3",
  "wav",
  "ogg",
  "oga",
  "m4a",
  "aac",
  "flac",
  "opus",
  "aiff",
];

const ARCHIVE_EXTS = ["zip", "rar", "7z", "tar", "gz", "bz2", "xz"];

const DOC_EXTS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "rtf",
  "odt",
  "ods",
  "odp",
  "md",
  "log",
  "json",
  "xml",
  "yaml",
  "yml",
  "epub",
];

// Types the browser can render inside an <img> tag. SVG/HTML are deliberately
// NOT uploadable (they can execute script when opened from a public bucket),
// but SVGs uploaded before this rule existed still display safely in <img>.
const BROWSER_IMAGE_EXTS = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "bmp",
  "avif",
  "svg",
];

const IMAGE_EXTS = Array.from(
  new Set([...UPLOADABLE_IMAGE_EXTS, ...BROWSER_IMAGE_EXTS])
);

const EXT_SET = (exts: string[]) => new Set(exts);

const ALLOWED_EXTENSIONS = EXT_SET([
  ...UPLOADABLE_IMAGE_EXTS,
  ...VIDEO_EXTS,
  ...AUDIO_EXTS,
  ...ARCHIVE_EXTS,
  ...DOC_EXTS,
]);

export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB (Supabase free-tier safe)
export const MAX_FILE_LABEL = "50 MB";

export const FILE_ACCEPT = [
  ...UPLOADABLE_IMAGE_EXTS,
  ...VIDEO_EXTS,
  ...AUDIO_EXTS,
  ...ARCHIVE_EXTS,
  ...DOC_EXTS,
]
  .map((ext) => `.${ext}`)
  .join(",");

export const ALLOWED_TYPES_LABEL =
  "Images (PNG, JPG, WEBP, GIF, BMP, AVIF, HEIC, TIFF), video (MP4, MOV, WEBM, MKV, AVI), " +
  "audio (MP3, WAV, OGG, M4A, FLAC), documents (PDF, Word, Excel, PPT, TXT, CSV, JSON…) " +
  "and archives (ZIP, RAR, 7Z, TAR, GZ).";

function getExtension(value: string): string {
  try {
    const pathname = new URL(value).pathname;
    const last = decodeURIComponent(pathname.split("/").pop() ?? "");
    return last.split(".").pop()?.toLowerCase() ?? "";
  } catch {
    return value.split(".").pop()?.toLowerCase() ?? "";
  }
}

function getLastPathSegment(value: string): string {
  try {
    return decodeURIComponent(new URL(value).pathname.split("/").pop() ?? "");
  } catch {
    return value.split("/").pop() ?? value;
  }
}

export function isAllowedFile(name: string, mimeType?: string | null): boolean {
  const ext = getExtension(name);
  if (ALLOWED_EXTENSIONS.has(ext)) return true;

  // Clipboard/file-picker files sometimes arrive without a usable extension.
  if (!ext && mimeType) {
    return (
      mimeType.startsWith("image/") ||
      mimeType.startsWith("video/") ||
      mimeType.startsWith("audio/") ||
      mimeType === "application/pdf"
    );
  }
  return false;
}

export function sanitizeFileName(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  return clean.slice(0, 120) || "file";
}

export function isBrowserImage(url: string | null | undefined): boolean {
  if (!url) return false;
  return BROWSER_IMAGE_EXTS.includes(getExtension(url));
}

/** Kept for backwards compatibility with older call sites. */
export function isImageUrl(url: string | null | undefined): boolean {
  return isBrowserImage(url);
}

export function getAttachmentKind(
  value: string,
  mimeType?: string | null
): AttachmentKind {
  const ext = getExtension(value);
  if (IMAGE_EXTS.includes(ext)) return "image";
  if (VIDEO_EXTS.includes(ext)) return "video";
  if (AUDIO_EXTS.includes(ext)) return "audio";
  if (ARCHIVE_EXTS.includes(ext)) return "archive";
  if (DOC_EXTS.includes(ext)) return "file";

  if (mimeType) {
    if (mimeType.startsWith("image/")) return "image";
    if (mimeType.startsWith("video/")) return "video";
    if (mimeType.startsWith("audio/")) return "audio";
  }
  return "file";
}

export function getAttachmentName(url: string): string {
  const raw = getLastPathSegment(url);
  // Strip the "<timestamp>-" prefix added by the uploader.
  return raw.replace(/^\d{10,}-/, "") || "Attachment";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
