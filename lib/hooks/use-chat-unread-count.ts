"use client";

import { useChat } from "@/lib/chat/chat-provider";

/** The seller's unread chat messages, kept live by ChatProvider's socket
 * (0 outside it, e.g. for admins). */
export function useChatUnreadCount() {
  return useChat()?.totalUnread ?? 0;
}
