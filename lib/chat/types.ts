/** Petope chat (api-meshy /api/chat) — the shapes the API and socket send. */

export type FileKind = "IMAGE" | "VIDEO" | "FILE";

export interface ChatAttachment {
  type: string;
  // IMAGE / VIDEO / FILE
  fileId?: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
  hasThumb?: boolean;
  width?: number | null;
  height?: number | null;
  /** Signed, relative to the API origin ("/api/chat/files/<id>?sig=…"). */
  path?: string;
  thumbPath?: string | null;
  // PRODUCT_LINK
  productId?: string;
  productName?: string;
  thumbnailPath?: string | null;
  price?: number | null;
  // ORDER_LINK / ORDER_QUOTE
  orderId?: string;
  orderNumber?: string;
  totalAmount?: number | null;
  payableAmount?: number | null;
  title?: string | null;
  statusLabel?: string | null;
  orderDate?: string | null;
  items?: { name?: string | null; quantity?: number | null; price?: number | null; unitPrice?: number }[];
  itemCount?: number | null;
  shippingCost?: number;
  // PRINT_FILE
  printFileId?: string;
  fileSize?: number;
  materialName?: string | null;
  quantity?: number;
  notes?: string | null;
  editServiceRequested?: boolean;
  imageIds?: string[];
  // CUSTOM_QUOTE
  quoteId?: string;
  quoteNumber?: string;
  revision?: number;
  fileNames?: string[];
  colorType?: string | null;
}

export interface QuotedMessage {
  id: string;
  senderId: string;
  text: string;
  attachmentType: string | null;
  attachmentName: string | null;
  thumbUrl: string | null;
  deleted: boolean;
}

export interface ChatMessage {
  id: string;
  seq: number;
  channelId: string;
  senderId: string;
  type: string;
  text: string;
  attachments: ChatAttachment[];
  quotedMessage: QuotedMessage | null;
  clientId: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  /** Local only: still sending / failed to send. */
  pending?: "sending" | "failed";
}

export interface ChatPerson {
  id: string;
  name: string;
  avatar: string | null;
  role: "MERCHANT" | "CUSTOMER";
  isActive: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
}

export interface LastMessagePreview {
  id: string;
  seq: number;
  senderId: string;
  text: string;
  attachmentType: string | null;
  attachmentLabel: string | null;
  createdAt: string;
  deleted: boolean;
}

export interface ChatChannel {
  id: string;
  type: string;
  customerId: string;
  merchantId: string;
  counterpart: ChatPerson;
  lastMessage: LastMessagePreview | null;
  lastMessageAt: string | null;
  unreadCount: number;
  myLastReadSeq: number;
  otherLastReadSeq: number;
  createdAt: string;
}

export interface MessageNewEvent {
  channelId: string;
  message: ChatMessage;
  unreadCount: number;
  totalUnread: number;
}
export interface MessageUpdatedEvent {
  channelId: string;
  message: ChatMessage;
}
export interface ReadEvent {
  channelId: string;
  userId: string;
  lastReadSeq: number | null;
  unreadCount?: number;
  totalUnread?: number;
}
export interface TypingEvent {
  channelId: string;
  userId: string;
  typing: boolean;
}
export interface PresenceEvent {
  userId: string;
  isOnline: boolean;
  lastSeenAt: string;
}

export interface ChatEvents {
  "message.new": MessageNewEvent;
  "message.updated": MessageUpdatedEvent;
  read: ReadEvent;
  typing: TypingEvent;
  presence: PresenceEvent;
  /** Local: the socket (re)connected — reload what may have been missed. */
  reconnected: Record<string, never>;
}
