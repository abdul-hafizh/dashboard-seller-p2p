import type { ChatPerson, LastMessagePreview } from "./types";

/** Same list and limit the API checks (api-meshy chatFiles.js). */
export const CHAT_MAX_BYTES = 25 * 1024 * 1024;
export const CHAT_MAX_TEXT = 4000;
export const CHAT_MAX_ATTACHMENTS = 10;
export const CHAT_EXTENSIONS = [
  "jpg", "jpeg", "png", "gif", "webp", "heic", "heif",
  "mp4", "m4v", "mov", "3gp", "webm",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip", "rar", "7z", "txt", "csv",
];
const PRINT_EXTENSIONS = ["stl", "obj", "3mf", "gcode", "step", "stp", "ply", "fbx", "glb", "gltf", "amf"];

/** Why this file can't be sent, or null if it can. */
export function fileProblem(file: File): string | null {
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  if (PRINT_EXTENSIONS.includes(ext)) return `${file.name}: file 3D dikirim customer lewat Kirim File Siap Print.`;
  if (!CHAT_EXTENSIONS.includes(ext)) return `${file.name}: jenis file .${ext || "?"} tidak didukung.`;
  if (file.size > CHAT_MAX_BYTES) return `${file.name}: ukuran maksimal 25 MB.`;
  if (file.size === 0) return `${file.name}: file kosong.`;
  return null;
}

export function formatFileSize(bytes?: number | null) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86_400_000);
  if (diff === 0) return "Hari ini";
  if (diff === 1) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: diff < 7 ? "long" : undefined, day: "numeric", month: "long", year: "numeric" });
}

export const sameDay = (a: string, b: string) => startOfDay(new Date(a)) === startOfDay(new Date(b));

/** List timestamp: time today, "Kemarin", else a short date. */
export function listTimeLabel(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86_400_000);
  if (diff === 0) return timeLabel(iso);
  if (diff === 1) return "Kemarin";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

/** "Online" / "Terakhir online 5 menit lalu" / "… kemarin 14.20". */
export function presenceLabel(person: Pick<ChatPerson, "isOnline" | "lastSeenAt">) {
  if (person.isOnline) return "Online";
  if (!person.lastSeenAt) return "Offline";
  const seen = new Date(person.lastSeenAt);
  const mins = Math.floor((Date.now() - seen.getTime()) / 60_000);
  if (mins < 1) return "Terakhir online baru saja";
  if (mins < 60) return `Terakhir online ${mins} menit lalu`;
  const diff = Math.round((startOfDay(new Date()) - startOfDay(seen)) / 86_400_000);
  if (diff === 0) return `Terakhir online hari ini ${timeLabel(person.lastSeenAt)}`;
  if (diff === 1) return `Terakhir online kemarin ${timeLabel(person.lastSeenAt)}`;
  return `Terakhir online ${seen.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`;
}

export function previewText(m: LastMessagePreview | null, myId: string) {
  if (!m) return "Belum ada pesan";
  if (m.deleted) return "Pesan dihapus";
  const prefix = m.senderId.toLowerCase() === myId.toLowerCase() ? "Kamu: " : "";
  const body = m.text?.split("\n")[0].replace(/[*_]/g, "") || m.attachmentLabel || "Lampiran";
  return prefix + body;
}

export const sameId = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** Renders WhatsApp-style *bold* and _italic_ the server's cards use. */
export function richSegments(text: string): { text: string; bold?: boolean; italic?: boolean }[] {
  const out: { text: string; bold?: boolean; italic?: boolean }[] = [];
  const re = /\*([^*\n]+)\*|_([^_\n]+)_/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
