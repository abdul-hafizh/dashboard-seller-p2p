"use client";

import { useMemo, useState } from "react";
import { Loader2, MessageCircle, Search } from "lucide-react";
import { toPublicAssetUrl } from "@/lib/resources/format";
import { listTimeLabel, previewText } from "@/lib/chat/format";
import type { ChatChannel, ChatPerson } from "@/lib/chat/types";
import { cn } from "@/lib/utils";

export function ChatAvatar({ person, size = 40 }: { person: Pick<ChatPerson, "name" | "avatar" | "isOnline">; size?: number }) {
  const src = toPublicAssetUrl(person.avatar);
  const initials = person.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className="flex size-full items-center justify-center overflow-hidden rounded-full bg-brand-purple/10 text-sm font-bold text-brand-purple">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploaded avatar
          <img src={src} alt="" className="size-full object-cover" />
        ) : (
          initials || "?"
        )}
      </div>
      {person.isOnline && <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-surface bg-success" title="Online" />}
    </div>
  );
}

export function ChannelList({
  channels,
  myId,
  selectedId,
  loading,
  hasMore,
  loadingMore,
  onSelect,
  onLoadMore,
}: {
  channels: ChatChannel[];
  myId: string;
  selectedId: string | null;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? channels.filter((c) => c.counterpart.name.toLowerCase().includes(q)) : channels;
  }, [channels, query]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-3">
        <h2 className="mb-2 text-base font-bold text-ink">Pesan</h2>
        <label className="flex h-9 items-center gap-2 rounded-xl bg-surface-muted px-3 text-sm">
          <Search className="size-4 text-ink-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama customer"
            className="w-full bg-transparent text-ink outline-none placeholder:text-ink-faint"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-5 animate-spin text-ink-faint" />
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-ink-soft">
            <MessageCircle className="size-8 text-ink-faint" />
            {query ? "Tidak ada chat dengan nama itu." : "Belum ada chat. Pesan dari customer akan muncul di sini."}
          </div>
        ) : (
          shown.map((c) => {
            const unread = c.unreadCount > 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelect(c.id)}
                className={cn(
                  "flex w-full items-center gap-3 border-b border-border/60 px-3 py-3 text-left transition-colors hover:bg-surface-muted",
                  selectedId === c.id && "bg-brand-purple/5",
                )}
              >
                <ChatAvatar person={c.counterpart} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={cn("truncate text-sm text-ink", unread ? "font-bold" : "font-semibold")}>{c.counterpart.name}</p>
                    <span className={cn("shrink-0 text-[11px]", unread ? "font-semibold text-brand-purple" : "text-ink-faint")}>
                      {listTimeLabel(c.lastMessageAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("truncate text-xs", unread ? "font-semibold text-ink" : "text-ink-soft", c.lastMessage?.deleted && "italic")}>
                      {previewText(c.lastMessage, myId)}
                    </p>
                    {unread && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-purple px-1.5 text-[11px] font-bold text-white">
                        {c.unreadCount > 99 ? "99+" : c.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
        {hasMore && !query && (
          <button type="button" onClick={onLoadMore} disabled={loadingMore} className="w-full py-3 text-xs font-semibold text-brand-purple hover:underline disabled:opacity-60">
            {loadingMore ? "Memuat..." : "Muat chat lainnya"}
          </button>
        )}
      </div>
    </div>
  );
}
