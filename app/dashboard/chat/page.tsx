"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useChat, useChatEvent } from "@/lib/chat/chat-provider";
import { sameId } from "@/lib/chat/format";
import type { ChatChannel, ChatMessage, LastMessagePreview } from "@/lib/chat/types";
import { ChannelList } from "@/components/chat/ChannelList";
import { ChannelView } from "@/components/chat/ChannelView";
import { cn } from "@/lib/utils";

const PAGE = 30;

const LABELS: Record<string, string> = {
  IMAGE: "📷 Mengirim foto",
  VIDEO: "🎬 Mengirim video",
  FILE: "📎 Mengirim file",
  PRODUCT_LINK: "🔗 Mengirim link produk",
  ORDER_LINK: "🔗 Mengirim link pesanan",
  ORDER_QUOTE: "🧾 Mengirim penawaran harga",
  CUSTOM_QUOTE: "🧾 Mengirim penawaran harga",
  PRINT_FILE: "📎 Mengirim file siap print",
};

function preview(m: ChatMessage): LastMessagePreview {
  const type = m.attachments[0]?.type ?? null;
  return {
    id: m.id,
    seq: m.seq,
    senderId: m.senderId,
    text: m.text,
    attachmentType: type,
    attachmentLabel: type ? (LABELS[type] ?? "📎 Lampiran") : null,
    createdAt: m.createdAt,
    deleted: !!m.deletedAt,
  };
}

/** Selected chat lives in ?c=<channelId> (links from Telegram/notifications can open one). */
function readSelected() {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("c");
}

export default function ChatPage() {
  const { user } = useAuth();
  const chat = useChat();
  const myId = user?.Id ?? "";
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // Only rendered in the browser (the dashboard shell waits for the session).
  const [selectedId, setSelectedId] = useState<string | null>(readSelected);

  /** First page again (on open, after a reconnect, or for a chat not listed yet). */
  const load = useCallback(() => {
    return apiFetch<{ channels: ChatChannel[]; hasMore: boolean }>("chat/channels", { query: { limit: PAGE } })
      .then((res) => {
        setChannels(res.data.channels);
        setHasMore(res.data.hasMore);
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : "Gagal memuat daftar chat."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const select = (id: string | null) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("c", id);
    else url.searchParams.delete("c");
    window.history.replaceState(null, "", url.toString());
  };

  // A chat opened by link that isn't on the first page of the list.
  useEffect(() => {
    if (!selectedId || loading || channels.some((c) => c.id === selectedId)) return;
    apiFetch<ChatChannel>(`chat/channels/${selectedId}`)
      .then((res) => setChannels((list) => (list.some((c) => c.id === res.data.id) ? list : [res.data, ...list])))
      .catch(() => select(null));
  }, [selectedId, loading, channels]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await apiFetch<{ channels: ChatChannel[]; hasMore: boolean }>("chat/channels", { query: { limit: PAGE, offset: channels.length } });
      setChannels((list) => [...list, ...res.data.channels.filter((c) => !list.some((x) => x.id === c.id))]);
      setHasMore(res.data.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  const patch = (id: string, fn: (c: ChatChannel) => ChatChannel) => setChannels((list) => list.map((c) => (c.id === id ? fn(c) : c)));

  useChatEvent("message.new", (e) => {
    if (!channels.some((c) => c.id === e.channelId)) {
      load();
      return;
    }
    setChannels((list) => {
      const current = list.find((c) => c.id === e.channelId)!;
      const updated = { ...current, lastMessage: preview(e.message), lastMessageAt: e.message.createdAt, unreadCount: e.unreadCount };
      return [updated, ...list.filter((c) => c.id !== e.channelId)];
    });
  });
  useChatEvent("message.updated", (e) => {
    patch(e.channelId, (c) => (c.lastMessage?.id === e.message.id ? { ...c, lastMessage: preview(e.message) } : c));
  });
  useChatEvent("read", (e) => {
    if (sameId(e.userId, myId)) {
      patch(e.channelId, (c) => ({ ...c, unreadCount: e.unreadCount ?? 0, myLastReadSeq: e.lastReadSeq ?? c.myLastReadSeq }));
    } else if (e.lastReadSeq !== null) {
      patch(e.channelId, (c) => ({ ...c, otherLastReadSeq: Math.max(c.otherLastReadSeq, e.lastReadSeq ?? 0) }));
    } else if (typeof e.unreadCount === "number") {
      // A message the other side deleted dropped out of my unread count.
      patch(e.channelId, (c) => ({ ...c, unreadCount: e.unreadCount! }));
    }
  });
  useChatEvent("presence", (e) => {
    setChannels((list) =>
      list.map((c) => (sameId(c.counterpart.id, e.userId) ? { ...c, counterpart: { ...c.counterpart, isOnline: e.isOnline, lastSeenAt: e.lastSeenAt } } : c)),
    );
  });
  useChatEvent("reconnected", () => {
    load();
  });

  const selected = channels.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="relative flex h-[calc(100vh-8rem)] overflow-hidden rounded-2xl border border-border bg-surface">
      <div className={cn("w-full shrink-0 border-r border-border md:block md:w-80", selected ? "hidden" : "block")}>
        <ChannelList
          channels={channels}
          myId={myId}
          selectedId={selectedId}
          loading={loading}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onSelect={select}
          onLoadMore={loadMore}
        />
      </div>
      <div className={cn("min-w-0 flex-1", selected ? "flex" : "hidden md:flex")}>
        {selected ? (
          <ChannelView key={selected.id} channel={selected} myId={myId} onBack={() => select(null)} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-ink-soft">
            <MessageCircle className="size-10 text-ink-faint" />
            Pilih chat di sebelah kiri
          </div>
        )}
      </div>
      {chat && !chat.connected && !loading && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs text-white shadow">
          <WifiOff className="size-3.5" /> Menghubungkan ulang...
        </div>
      )}
    </div>
  );
}
