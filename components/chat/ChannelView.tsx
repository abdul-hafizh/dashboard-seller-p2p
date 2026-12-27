"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, Check, CheckCheck, Clock, Loader2, Pencil, Reply, RotateCw, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { chatFileUrl, useChatEvent } from "@/lib/chat/chat-provider";
import { dayLabel, presenceLabel, richSegments, sameDay, sameId, timeLabel } from "@/lib/chat/format";
import type { ChatAttachment, ChatChannel, ChatMessage } from "@/lib/chat/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import { ChatAvatar } from "./ChannelList";
import { Composer } from "./Composer";
import { MessageAttachments } from "./CustomAttachment";

const SERVER_CARDS = new Set(["ORDER_QUOTE", "CUSTOM_QUOTE", "PRINT_FILE"]);
const hasServerCard = (m: ChatMessage) => m.attachments.some((a) => SERVER_CARDS.has(a.type));

function merge(list: ChatMessage[], incoming: ChatMessage[]) {
  const byKey = new Map<string, ChatMessage>();
  for (const m of list) byKey.set(m.id, m);
  for (const m of incoming) {
    // The server copy replaces our optimistic one (same clientId).
    if (m.clientId) {
      for (const [k, v] of byKey) if (v.pending && v.clientId === m.clientId) byKey.delete(k);
    }
    byKey.set(m.id, m);
  }
  return [...byKey.values()].sort((a, b) => (a.pending ? Infinity : a.seq) - (b.pending ? Infinity : b.seq));
}

export function ChannelView({ channel, myId, onBack }: { channel: ChatChannel; myId: string; onBack: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typing, setTyping] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [, tick] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickBottom = useRef(true);
  const keepFrom = useRef<number | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelId = channel.id;
  const other = channel.counterpart;

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    apiFetch(`chat/channels/${channelId}/read`, { method: "POST" }).catch(() => {});
  }, [channelId]);

  // Load the latest page when the chat opens (the page remounts this per chat).
  useEffect(() => {
    let cancelled = false;
    apiFetch<{ messages: ChatMessage[]; hasMore: boolean }>(`chat/channels/${channelId}/messages`, { query: { limit: 30 } })
      .then((res) => {
        if (cancelled) return;
        setMessages(res.data.messages);
        setHasMore(res.data.hasMore);
        markRead();
      })
      .catch((e) => !cancelled && toast.error(e instanceof ApiError ? e.message : "Gagal memuat chat."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [channelId, markRead]);

  // "Terakhir online 5 menit lalu" keeps moving.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    window.addEventListener("focus", markRead);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", markRead);
    };
  }, [markRead]);

  const loadOlder = async () => {
    const oldest = messages.find((m) => !m.pending);
    if (!oldest || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    keepFrom.current = scrollRef.current ? scrollRef.current.scrollHeight - scrollRef.current.scrollTop : null;
    try {
      const res = await apiFetch<{ messages: ChatMessage[]; hasMore: boolean }>(`chat/channels/${channelId}/messages`, {
        query: { before: oldest.seq, limit: 30 },
      });
      setMessages((list) => merge(list, res.data.messages));
      setHasMore(res.data.hasMore);
    } catch {
      keepFrom.current = null;
    } finally {
      setLoadingOlder(false);
    }
  };

  // Scroll: stay at the bottom for new messages; keep the place when older ones load above.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepFrom.current !== null) {
      el.scrollTop = el.scrollHeight - keepFrom.current;
      keepFrom.current = null;
    } else if (stickBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, typing]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (el.scrollTop < 80) loadOlder();
  };

  // --- live events ---
  useChatEvent("message.new", (e) => {
    if (e.channelId !== channelId) return;
    const mine = sameId(e.message.senderId, myId);
    if (mine) stickBottom.current = true;
    setMessages((list) => merge(list, [e.message]));
    if (!mine) {
      setTyping(false);
      markRead();
    }
  });
  useChatEvent("message.updated", (e) => {
    if (e.channelId !== channelId) return;
    setMessages((list) => list.map((m) => (m.id === e.message.id ? e.message : m.quotedMessage?.id === e.message.id && e.message.deletedAt ? { ...m, quotedMessage: { ...m.quotedMessage, deleted: true, text: "" } } : m)));
  });
  useChatEvent("typing", (e) => {
    if (e.channelId !== channelId || !sameId(e.userId, other.id)) return;
    setTyping(e.typing);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (e.typing) typingTimer.current = setTimeout(() => setTyping(false), 6000);
  });
  useChatEvent("reconnected", () => {
    const last = [...messages].reverse().find((m) => !m.pending);
    apiFetch<{ messages: ChatMessage[] }>(`chat/channels/${channelId}/messages`, { query: last ? { after: last.seq, limit: 100 } : { limit: 30 } })
      .then((res) => {
        setMessages((list) => merge(list, res.data.messages));
        markRead();
      })
      .catch(() => {});
  });

  // --- actions ---
  const send = async (text: string, attachments: ChatAttachment[], retryOf?: ChatMessage) => {
    const clientId = retryOf?.clientId ?? crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: `local-${clientId}`,
      seq: 0,
      channelId,
      senderId: myId,
      type: "regular",
      text,
      attachments,
      quotedMessage: replyTo
        ? { id: replyTo.id, senderId: replyTo.senderId, text: replyTo.text, attachmentType: replyTo.attachments[0]?.type ?? null, attachmentName: null, thumbUrl: null, deleted: false }
        : (retryOf?.quotedMessage ?? null),
      clientId,
      createdAt: new Date().toISOString(),
      editedAt: null,
      deletedAt: null,
      pending: "sending",
    };
    const quotedMessageId = optimistic.quotedMessage?.id;
    stickBottom.current = true;
    setMessages((list) => merge(list.filter((m) => m.id !== optimistic.id), [optimistic]));
    setReplyTo(null);
    try {
      const res = await apiFetch<ChatMessage>(`chat/channels/${channelId}/messages`, {
        method: "POST",
        json: { text, attachments, quotedMessageId, clientId },
      });
      setMessages((list) => merge(list, [res.data]));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Pesan gagal terkirim.");
      setMessages((list) => list.map((m) => (m.id === optimistic.id ? { ...m, pending: "failed" } : m)));
    }
  };

  const edit = async (message: ChatMessage, text: string) => {
    try {
      const res = await apiFetch<ChatMessage>(`chat/messages/${message.id}`, { method: "PATCH", json: { text } });
      setMessages((list) => list.map((m) => (m.id === message.id ? res.data : m)));
      setEditing(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal mengubah pesan.");
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const res = await apiFetch<ChatMessage>(`chat/messages/${deleting.id}`, { method: "DELETE" });
      setMessages((list) => list.map((m) => (m.id === deleting.id ? res.data : m)));
      setDeleting(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menghapus pesan.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const nameOf = (senderId: string) => (sameId(senderId, myId) ? "Kamu" : other.name);

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <button type="button" onClick={onBack} className="text-ink-soft hover:text-ink md:hidden" title="Kembali">
          <ArrowLeft className="size-5" />
        </button>
        <ChatAvatar person={other} size={40} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-ink">{other.name}</p>
          <p className={cn("truncate text-xs", typing ? "font-semibold text-brand-purple" : other.isOnline ? "text-success" : "text-ink-soft")}>
            {typing ? "sedang mengetik..." : presenceLabel(other)}
          </p>
        </div>
      </div>

      {!other.isActive && (
        <div className="bg-surface-muted px-4 py-2 text-center text-xs text-ink-soft">Akun customer ini sudah tidak aktif.</div>
      )}

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto bg-bg px-4 py-3">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-6 animate-spin text-ink-faint" />
          </div>
        ) : (
          <>
            {loadingOlder && (
              <div className="flex justify-center py-2">
                <Loader2 className="size-4 animate-spin text-ink-faint" />
              </div>
            )}
            {!hasMore && messages.length > 0 && <p className="py-2 text-center text-[11px] text-ink-faint">Awal percakapan</p>}
            {messages.length === 0 && <p className="py-10 text-center text-sm text-ink-soft">Belum ada pesan. Sapa customer kamu!</p>}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-ink-soft shadow-sm">{dayLabel(m.createdAt)}</span>
                    </div>
                  )}
                  <Bubble
                    message={m}
                    mine={sameId(m.senderId, myId)}
                    read={!m.pending && m.seq <= channel.otherLastReadSeq}
                    quotedName={m.quotedMessage ? nameOf(m.quotedMessage.senderId) : ""}
                    onReply={() => {
                      setEditing(null);
                      setReplyTo(m);
                    }}
                    onEdit={() => {
                      setReplyTo(null);
                      setEditing(m);
                    }}
                    onDelete={() => setDeleting(m)}
                    onRetry={() => send(m.text, m.attachments, m)}
                    onDiscard={() => setMessages((list) => list.filter((x) => x.id !== m.id))}
                  />
                </Fragment>
              );
            })}
            {typing && (
              <div className="mt-2 flex">
                <span className="rounded-2xl rounded-bl-sm bg-surface px-3 py-2 text-xs text-ink-soft shadow-sm">mengetik...</span>
              </div>
            )}
          </>
        )}
      </div>

      <Composer
        // A fresh composer for each edit (prefilled) and after it.
        key={editing ? `edit-${editing.id}` : "new"}
        channelId={channelId}
        customerUserId={channel.customerId}
        replyTo={replyTo}
        editing={editing}
        replyName={replyTo ? nameOf(replyTo.senderId) : ""}
        onCancelReply={() => setReplyTo(null)}
        onCancelEdit={() => setEditing(null)}
        onSend={(text, attachments) => send(text, attachments)}
        onEdit={edit}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Hapus pesan?"
        description="Pesan akan dihapus untuk kamu dan customer."
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function Bubble({
  message: m,
  mine,
  read,
  quotedName,
  onReply,
  onEdit,
  onDelete,
  onRetry,
  onDiscard,
}: {
  message: ChatMessage;
  mine: boolean;
  read: boolean;
  quotedName: string;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const deleted = !!m.deletedAt;
  const card = hasServerCard(m);
  const canAct = !deleted && !m.pending;

  return (
    <div className={cn("group mt-1.5 flex items-end gap-1", mine ? "justify-end" : "justify-start")}>
      {mine && canAct && (
        <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
          <ActionButton title="Balas" onClick={onReply} icon={<Reply className="size-3.5" />} />
          {!card && <ActionButton title="Edit" onClick={onEdit} icon={<Pencil className="size-3.5" />} />}
          {!card && <ActionButton title="Hapus" onClick={onDelete} icon={<Trash2 className="size-3.5" />} />}
        </div>
      )}
      <div className={cn("flex max-w-[75%] flex-col gap-1", mine ? "items-end" : "items-start")}>
        {deleted ? (
          <div className="rounded-2xl border border-dashed border-border px-3 py-2 text-xs italic text-ink-faint">Pesan ini telah dihapus</div>
        ) : (
          <>
            {(m.text || m.quotedMessage) && (
              <div
                className={cn(
                  "rounded-2xl px-3 py-2 text-sm shadow-sm",
                  mine ? "rounded-br-sm bg-brand-purple text-white" : "rounded-bl-sm bg-surface text-ink",
                  m.pending === "failed" && "opacity-70",
                )}
              >
                {m.quotedMessage && (
                  <div className={cn("mb-1.5 flex gap-2 rounded-lg border-l-2 px-2 py-1 text-xs", mine ? "border-white/70 bg-white/15" : "border-brand-purple bg-surface-muted")}>
                    {m.quotedMessage.thumbUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- signed file from the API
                      <img src={chatFileUrl(m.quotedMessage.thumbUrl)!} alt="" className="size-8 rounded object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold">{quotedName}</p>
                      <p className="line-clamp-2 opacity-80">
                        {m.quotedMessage.deleted ? "Pesan dihapus" : m.quotedMessage.text || m.quotedMessage.attachmentName || "Lampiran"}
                      </p>
                    </div>
                  </div>
                )}
                {m.text && (
                  <p className="whitespace-pre-wrap break-words">
                    {richSegments(m.text).map((s, i) => (
                      <span key={i} className={cn(s.bold && "font-bold", s.italic && "italic")}>
                        {s.text}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            )}
            {m.attachments.length > 0 && <MessageAttachments attachments={m.attachments} mine={mine} />}
          </>
        )}
        <div className="flex items-center gap-1 px-1 text-[10px] text-ink-faint">
          {m.editedAt && !deleted && <span>diedit ·</span>}
          <span>{timeLabel(m.createdAt)}</span>
          {mine &&
            !deleted &&
            (m.pending === "sending" ? (
              <Clock className="size-3" />
            ) : m.pending === "failed" ? (
              <span className="flex items-center gap-1 font-semibold text-error">
                <AlertCircle className="size-3" /> Gagal
                <button type="button" onClick={onRetry} className="inline-flex items-center gap-0.5 underline">
                  <RotateCw className="size-3" /> Kirim ulang
                </button>
                <button type="button" onClick={onDiscard} className="underline">
                  Buang
                </button>
              </span>
            ) : read ? (
              <CheckCheck className="size-3.5 text-info" aria-label="Dibaca" />
            ) : (
              <Check className="size-3.5" aria-label="Terkirim" />
            ))}
        </div>
      </div>
      {!mine && canAct && (
        <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
          <ActionButton title="Balas" onClick={onReply} icon={<Reply className="size-3.5" />} />
        </div>
      )}
    </div>
  );
}

function ActionButton({ title, onClick, icon }: { title: string; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button type="button" title={title} onClick={onClick} className="flex size-7 items-center justify-center rounded-full text-ink-faint hover:bg-surface-muted hover:text-ink">
      {icon}
    </button>
  );
}
