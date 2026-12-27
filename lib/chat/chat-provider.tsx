"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { apiFetch } from "@/lib/api-client";
import type { ChatEvents } from "./types";

type Handler<K extends keyof ChatEvents> = (payload: ChatEvents[K]) => void;

interface ChatContextValue {
  connected: boolean;
  totalUnread: number;
  setTotalUnread: (n: number) => void;
  on: <K extends keyof ChatEvents>(event: K, handler: Handler<K>) => () => void;
  emitTyping: (channelId: string, typing: boolean) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

/** The API's own origin (the socket connects to it directly, not via the proxy). */
export function apiOrigin() {
  return (process.env.NEXT_PUBLIC_API_ORIGIN || "").replace(/\/+$/, "");
}

/** A file link from a message ("/api/chat/files/…?sig=…") made absolute. */
export function chatFileUrl(path?: string | null) {
  if (!path) return null;
  return /^https?:\/\//i.test(path) ? path : `${apiOrigin()}${path}`;
}

/**
 * One realtime connection for the whole dashboard (the bell and the chat page
 * share it). The browser never holds the login token: each (re)connect asks
 * the proxy for a 2-minute ticket (GET /chat/socket-token).
 */
export function ChatProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [totalUnread, setTotalUnread] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const listeners = useRef(new Map<string, Set<(p: unknown) => void>>());

  const dispatch = useCallback((event: string, payload: unknown) => {
    listeners.current.get(event)?.forEach((fn) => fn(payload));
  }, []);

  const refreshUnread = useCallback(() => {
    apiFetch<{ totalUnread: number }>("chat/unread")
      .then((res) => setTotalUnread(res.data.totalUnread))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled) return;
    refreshUnread();
    let first = true;
    const socket = io(apiOrigin() || undefined, {
      transports: ["websocket", "polling"],
      auth: (cb) => {
        apiFetch<{ token: string }>("chat/socket-token")
          .then((res) => cb({ token: res.data.token }))
          .catch(() => cb({ token: "" }));
      },
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      if (!first) {
        refreshUnread();
        dispatch("reconnected", {});
      }
      first = false;
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("message.new", (p: ChatEvents["message.new"]) => {
      setTotalUnread(p.totalUnread);
      dispatch("message.new", p);
    });
    socket.on("read", (p: ChatEvents["read"]) => {
      if (typeof p.totalUnread === "number") setTotalUnread(p.totalUnread);
      dispatch("read", p);
    });
    for (const ev of ["message.updated", "typing", "presence"] as const) socket.on(ev, (p: unknown) => dispatch(ev, p));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [enabled, dispatch, refreshUnread]);

  const on = useCallback(<K extends keyof ChatEvents>(event: K, handler: Handler<K>) => {
    const set = listeners.current.get(event) ?? new Set();
    set.add(handler as (p: unknown) => void);
    listeners.current.set(event, set);
    return () => {
      set.delete(handler as (p: unknown) => void);
    };
  }, []);

  const emitTyping = useCallback((channelId: string, typing: boolean) => {
    socketRef.current?.emit("typing", { channelId, typing });
  }, []);

  return (
    <ChatContext.Provider value={{ connected, totalUnread, setTotalUnread, on, emitTyping }}>{children}</ChatContext.Provider>
  );
}

export function useChat() {
  return useContext(ChatContext);
}

/** Subscribes to a chat event for the component's lifetime (latest handler always used). */
export function useChatEvent<K extends keyof ChatEvents>(event: K, handler: Handler<K>) {
  const chat = useChat();
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!chat) return;
    return chat.on(event, (p) => ref.current(p));
  }, [chat, event]);
}
