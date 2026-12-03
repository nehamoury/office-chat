const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif)(\?.*)?$/i;

export function isImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return IMAGE_EXT_REGEX.test(url);
}

export function getAttachmentName(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const raw = decodeURIComponent(pathname.split("/").pop() || "file");
    // Strip leading "<timestamp>-" prefix if present
    return raw.replace(/^\d{10,}-/, "");
  } catch {
    return "Attachment";
  }
}
