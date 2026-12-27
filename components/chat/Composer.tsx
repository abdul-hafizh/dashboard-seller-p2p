"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, Paperclip, Pencil, Reply, SendHorizonal, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { chatFileUrl, useChat } from "@/lib/chat/chat-provider";
import { CHAT_EXTENSIONS, CHAT_MAX_ATTACHMENTS, CHAT_MAX_TEXT, fileProblem, formatFileSize } from "@/lib/chat/format";
import type { ChatAttachment, ChatMessage } from "@/lib/chat/types";
import { ShareActions } from "./ShareActions";

interface PendingFile {
  key: string;
  name: string;
  size: number;
  attachment?: ChatAttachment;
  error?: string;
}

export function Composer({
  channelId,
  customerUserId,
  replyTo,
  editing,
  replyName,
  onCancelReply,
  onCancelEdit,
  onSend,
  onEdit,
}: {
  channelId: string;
  customerUserId: string;
  replyTo: ChatMessage | null;
  editing: ChatMessage | null;
  replyName: string;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSend: (text: string, attachments: ChatAttachment[]) => Promise<void>;
  onEdit: (message: ChatMessage, text: string) => Promise<void>;
}) {
  const chat = useChat();
  const [text, setText] = useState(editing?.text ?? "");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingSentAt = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Remounted per chat and per edit (see ChannelView), so state starts right.
  useEffect(() => {
    if (replyTo || editing) inputRef.current?.focus();
  }, [replyTo, editing]);

  // Grow with the text, up to ~6 lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const stopTyping = () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = null;
    if (typingSentAt.current) chat?.emitTyping(channelId, false);
    typingSentAt.current = 0;
  };

  useEffect(() => stopTyping, [channelId]); // eslint-disable-line react-hooks/exhaustive-deps

  const onType = (value: string) => {
    setText(value.slice(0, CHAT_MAX_TEXT));
    if (editing) return;
    if (Date.now() - typingSentAt.current > 3000) {
      chat?.emitTyping(channelId, true);
      typingSentAt.current = Date.now();
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 4000);
  };

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    const room = CHAT_MAX_ATTACHMENTS - files.length;
    if (picked.length > room) toast.error(`Maksimal ${CHAT_MAX_ATTACHMENTS} lampiran per pesan.`);
    for (const file of picked.slice(0, Math.max(room, 0))) {
      const problem = fileProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      const key = `${file.name}-${file.size}-${Math.random()}`;
      setFiles((f) => [...f, { key, name: file.name, size: file.size }]);
      const form = new FormData();
      form.append("file", file);
      apiFetch<ChatAttachment>(`chat/channels/${channelId}/files`, { method: "POST", formData: form })
        .then((res) => setFiles((f) => f.map((p) => (p.key === key ? { ...p, attachment: res.data } : p))))
        .catch((e) => {
          const message = e instanceof ApiError ? e.message : "Upload gagal.";
          toast.error(`${file.name}: ${message}`);
          setFiles((f) => f.filter((p) => p.key !== key));
        });
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const uploading = files.some((f) => !f.attachment);
  const canSend = !busy && !uploading && (text.trim().length > 0 || (!editing && files.length > 0));

  const submit = async () => {
    if (!canSend) return;
    setBusy(true);
    stopTyping();
    try {
      if (editing) {
        await onEdit(editing, text.trim());
      } else {
        const attachments = files.map((f) => f.attachment!).filter(Boolean);
        const body = text.trim();
        setText("");
        setFiles([]);
        await onSend(body, attachments);
      }
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="border-t border-border bg-surface p-3">
      {(replyTo || editing) && (
        <div className="mb-2 flex items-start gap-2 rounded-xl bg-surface-muted px-3 py-2 text-xs">
          {editing ? <Pencil className="mt-0.5 size-3.5 text-brand-purple" /> : <Reply className="mt-0.5 size-3.5 text-brand-purple" />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-brand-purple">{editing ? "Edit pesan" : `Balas ${replyName}`}</p>
            <p className="truncate text-ink-soft">
              {(editing ?? replyTo)!.text || (editing ?? replyTo)!.attachments[0]?.fileName || "Lampiran"}
            </p>
          </div>
          <button type="button" onClick={editing ? onCancelEdit : onCancelReply} className="text-ink-faint hover:text-ink" title="Batal">
            <X className="size-4" />
          </button>
        </div>
      )}

      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <div key={f.key} className="flex max-w-56 items-center gap-2 rounded-xl border border-border bg-surface px-2 py-1.5 text-xs">
              {f.attachment?.type === "IMAGE" && f.attachment.thumbPath ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed file from the API
                <img src={chatFileUrl(f.attachment.thumbPath)!} alt="" className="size-8 rounded-md object-cover" />
              ) : f.attachment ? (
                <FileText className="size-4 text-brand-purple" />
              ) : (
                <Loader2 className="size-4 animate-spin text-ink-faint" />
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{f.name}</p>
                <p className="text-ink-faint">{f.attachment ? formatFileSize(f.size) : "Mengunggah..."}</p>
              </div>
              <button type="button" onClick={() => setFiles((list) => list.filter((p) => p.key !== f.key))} className="text-ink-faint hover:text-ink" title="Hapus">
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-1">
        {!editing && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Kirim foto, video atau dokumen (maks. 25 MB)"
              className="flex size-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
            >
              <Paperclip className="size-4.5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept={CHAT_EXTENSIONS.map((e) => `.${e}`).join(",")}
              onChange={(e) => addFiles(e.target.files)}
            />
            <ShareActions customerUserId={customerUserId} onSend={onSend} />
          </>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={(e) => onType(e.target.value)}
          onPaste={(e) => {
            if (!editing && e.clipboardData.files.length) {
              e.preventDefault();
              addFiles(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape") {
              if (editing) onCancelEdit();
              else if (replyTo) onCancelReply();
            }
          }}
          placeholder={editing ? "Ubah pesan..." : "Tulis pesan... (Enter kirim, Shift+Enter baris baru)"}
          className="max-h-40 min-h-9 flex-1 resize-none rounded-2xl bg-surface-muted px-4 py-2 text-sm text-ink outline-none placeholder:text-ink-faint"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          title={uploading ? "Tunggu upload selesai" : "Kirim"}
          className="brand-gradient flex size-9 shrink-0 items-center justify-center rounded-full text-white transition-opacity disabled:opacity-40"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <SendHorizonal className="size-4" />}
        </button>
      </div>
      {text.length > CHAT_MAX_TEXT - 200 && (
        <p className="mt-1 text-right text-[11px] text-ink-faint">
          {text.length}/{CHAT_MAX_TEXT}
        </p>
      )}
    </div>
  );
}
