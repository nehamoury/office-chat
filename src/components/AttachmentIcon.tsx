import {
  FileArchive,
  FileImage,
  FileMusic,
  FilePlay,
  FileText,
} from "lucide-react";
import type { AttachmentKind } from "@/lib/attachments";

const ICONS: Record<AttachmentKind, typeof FileText> = {
  image: FileImage,
  video: FilePlay,
  audio: FileMusic,
  archive: FileArchive,
  file: FileText,
};

interface AttachmentIconProps {
  kind: AttachmentKind;
  className?: string;
}

export default function AttachmentIcon({
  kind,
  className,
}: AttachmentIconProps) {
  const Icon = ICONS[kind] ?? FileText;
  return <Icon className={className} aria-hidden="true" />;
}
