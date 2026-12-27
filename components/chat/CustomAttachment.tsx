"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { ChevronRight, Download, FileText, ImageOff, Package, Receipt } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatCurrency, toPublicAssetUrl } from "@/lib/resources/format";
import { orderDisplay, type OrderDisplaySource } from "@/lib/order-display";
import { chatFileUrl } from "@/lib/chat/chat-provider";
import { formatFileSize } from "@/lib/chat/format";
import type { ChatAttachment } from "@/lib/chat/types";
import { Modal } from "@/components/ui/Modal";
import { PrintFileCard } from "@/components/printfiles/PrintFileCard";
import { QuoteCard } from "@/components/chat/QuoteCard";

/** Everything a chat message can carry: photos, videos and documents
 * (uploaded to our API), and the cards the app, this dashboard and the
 * server send (PRODUCT_LINK, ORDER_LINK, ORDER_QUOTE, CUSTOM_QUOTE, PRINT_FILE). */
export function MessageAttachments({ attachments, mine }: { attachments: ChatAttachment[]; mine: boolean }) {
  const [viewing, setViewing] = useState<ChatAttachment | null>(null);
  const images = attachments.filter((a) => a.type === "IMAGE");
  const others = attachments.filter((a) => a.type !== "IMAGE");

  return (
    <div className={`flex flex-col gap-2 ${mine ? "items-end" : "items-start"}`}>
      {images.length > 0 && (
        <div className={`grid gap-1 ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {images.map((a) => (
            <ImageThumb key={a.fileId} attachment={a} single={images.length === 1} onOpen={() => setViewing(a)} />
          ))}
        </div>
      )}
      {others.map((a, i) => (
        <AttachmentCard key={a.fileId ?? `${a.type}-${i}`} attachment={a} />
      ))}

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.fileName ?? "Foto"} size="lg">
        {viewing && (
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed file from the API */}
            <img src={chatFileUrl(viewing.path)!} alt={viewing.fileName ?? ""} className="max-h-[70vh] w-auto rounded-xl object-contain" />
            <a href={`${chatFileUrl(viewing.path)}&download=1`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-purple hover:underline">
              <Download className="size-4" /> Unduh ({formatFileSize(viewing.size)})
            </a>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ImageThumb({ attachment, single, onOpen }: { attachment: ChatAttachment; single: boolean; onOpen: () => void }) {
  const src = chatFileUrl(attachment.thumbPath || attachment.path);
  const ratio = attachment.width && attachment.height ? attachment.width / attachment.height : 4 / 3;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={attachment.fileName}
      className="overflow-hidden rounded-xl border border-border bg-surface-muted"
      style={single ? { width: Math.min(260, 260 * Math.min(ratio, 1.6)), aspectRatio: String(Math.max(0.6, Math.min(ratio, 1.6))) } : { width: 128, height: 128 }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed file from the API
        <img src={src} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <ImageOff className="m-auto size-5 text-ink-faint" />
      )}
    </button>
  );
}

function AttachmentCard({ attachment: a }: { attachment: ChatAttachment }) {
  switch (a.type) {
    case "VIDEO":
      return (
        <video controls preload="metadata" src={chatFileUrl(a.path) ?? undefined} className="max-h-72 w-72 rounded-xl border border-border bg-black" />
      );
    case "FILE":
      return <FileCard attachment={a} />;
    case "PRODUCT_LINK":
      return <ProductLinkCard attachment={a} />;
    case "ORDER_LINK":
      return <OrderLinkCard attachment={a} />;
    case "ORDER_QUOTE":
      return <OrderQuoteCard attachment={a} />;
    case "CUSTOM_QUOTE":
      return a.quoteId ? (
        <QuoteCard
          quoteId={a.quoteId}
          quoteNumber={a.quoteNumber}
          revision={a.revision}
          payableAmount={a.payableAmount ?? undefined}
          summary={[a.fileNames?.join(", "), a.materialName, a.quantity ? `${a.quantity} pcs` : null].filter(Boolean).join(" · ")}
        />
      ) : null;
    case "PRINT_FILE":
      return a.printFileId ? (
        <PrintFileCard
          showCreateOrder
          file={{
            id: a.printFileId,
            fileName: a.fileName ?? "File cetak",
            fileSize: a.fileSize,
            materialName: a.materialName,
            quantity: a.quantity,
            notes: a.notes,
            editServiceRequested: a.editServiceRequested,
            imageIds: a.imageIds,
          }}
        />
      ) : null;
    default:
      return null;
  }
}

function FileCard({ attachment }: { attachment: ChatAttachment }) {
  const url = chatFileUrl(attachment.path);
  const ext = attachment.fileName?.split(".").pop()?.toUpperCase() ?? "FILE";
  return (
    <a
      href={url ? `${url}&download=1` : undefined}
      className="flex w-64 items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 text-left transition-colors hover:bg-surface-muted"
    >
      <div className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-purple/10 text-brand-purple">
        <FileText className="size-4" />
        <span className="text-[9px] font-bold">{ext.slice(0, 4)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{attachment.fileName}</p>
        <p className="text-xs text-ink-soft">{formatFileSize(attachment.size)}</p>
      </div>
      <Download className="size-4 shrink-0 text-ink-faint" />
    </a>
  );
}

function OrderQuoteCard({ attachment }: { attachment: ChatAttachment }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => attachment.orderId && router.push(`/dashboard/orders/${attachment.orderId}`)}
      className="flex w-64 items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 text-left transition-colors hover:bg-surface-muted"
    >
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10 text-brand-orange-deep">
        <Receipt className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-orange-deep">Penawaran pesanan</p>
        <p className="truncate text-sm font-semibold text-ink">#{attachment.orderNumber}</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-ink-faint" />
    </button>
  );
}

interface ProductPreview {
  Id: string;
  ProductName: string;
  Description?: string | null;
  Price?: number;
  ThumbnailPath?: string | null;
  Stock?: number;
}

function ProductLinkCard({ attachment }: { attachment: ChatAttachment }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductPreview | null>(null);

  const productId = attachment.productId;
  const name = attachment.productName ?? "Produk";
  const price = attachment.price;
  const thumbUrl = toPublicAssetUrl(attachment.thumbnailPath);

  const handleOpen = async () => {
    if (!productId) return;
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ProductPreview>(`products/${productId}`);
      setProduct(res.data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Produk tidak ditemukan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="flex w-60 items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 text-left transition-colors hover:bg-surface-muted"
      >
        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-muted">
          {thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- externally-hosted upload
            <img src={thumbUrl} alt="" className="size-full object-cover" />
          ) : (
            <ImageOff className="size-4 text-ink-faint" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{name}</p>
          {price !== undefined && price !== null && <p className="text-xs font-semibold text-orange-600">{formatCurrency(price)}</p>}
        </div>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Detail Produk" size="sm">
        {loading ? (
          <p className="text-sm text-ink-soft">Memuat...</p>
        ) : error ? (
          <p className="text-sm text-error">{error}</p>
        ) : product ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-muted">
                {toPublicAssetUrl(product.ThumbnailPath) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={toPublicAssetUrl(product.ThumbnailPath)!} alt="" className="size-full object-cover" />
                ) : (
                  <Package className="size-5 text-ink-faint" />
                )}
              </div>
              <div>
                <p className="font-bold text-ink">{product.ProductName}</p>
                {product.Price !== undefined && <p className="text-sm font-semibold text-orange-600">{formatCurrency(product.Price)}</p>}
                {product.Stock !== undefined && <p className="text-xs text-ink-soft">Stok: {product.Stock}</p>}
              </div>
            </div>
            {product.Description && <p className="text-sm text-ink-soft">{product.Description}</p>}
          </div>
        ) : null}
      </Modal>
    </>
  );
}

function OrderLinkCard({ attachment }: { attachment: ChatAttachment }) {
  const router = useRouter();
  const orderId = attachment.orderId;
  const orderNumber = attachment.orderNumber ?? "Pesanan";
  const totalAmount = attachment.payableAmount ?? attachment.totalAmount;
  const items = attachment.items ?? [];
  const itemCount = attachment.itemCount ?? items.length;
  const info = [
    attachment.orderDate ? new Date(attachment.orderDate).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : null,
    attachment.statusLabel,
  ].filter(Boolean);

  // Cards without a title (sent from older screens) look the order up. Same
  // SWR key as the order detail page; a 403 just keeps the number + icon.
  const needsLookup = !!orderId && !attachment.title;
  const { data } = useSWR(needsLookup ? ["orders", orderId] : null, () => apiFetch<OrderDisplaySource>(`orders/${orderId}`));
  const looked = data?.data ? orderDisplay(data.data) : null;

  const title = attachment.title?.trim() || looked?.title;
  const thumbUrl = toPublicAssetUrl(attachment.thumbnailPath ?? looked?.thumbnailPath);

  return (
    <button
      type="button"
      title="Lihat detail pesanan"
      onClick={() => orderId && router.push(`/dashboard/orders/${orderId}`)}
      className="flex w-64 cursor-pointer flex-col gap-2 rounded-2xl border border-border bg-surface p-2.5 text-left transition-colors hover:bg-surface-muted"
    >
      <div className="flex w-full items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-purple-100">
          {thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- externally-hosted upload
            <img src={thumbUrl} alt="" className="size-full object-cover" />
          ) : (
            <Receipt className="size-5 text-purple-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{title || `#${orderNumber}`}</p>
          {title && <p className="truncate text-xs text-ink-soft">#{orderNumber}</p>}
          {info.length > 0 && <p className="truncate text-xs text-ink-soft">{info.join(" · ")}</p>}
        </div>
        <ChevronRight className="size-4 shrink-0 text-ink-faint" />
      </div>
      {items.length > 0 && (
        <div className="w-full text-xs text-ink-soft">
          {items.map((item, i) => (
            <p key={i} className="truncate">
              {/* The name is already above when there's just one. */}
              {itemCount > 1 && `${item.name ?? "Barang"} · `}
              {item.price ? `${item.quantity ?? 1} × ${formatCurrency(item.price)}` : `${item.quantity ?? 1} pcs`}
            </p>
          ))}
          {itemCount > items.length && <p>+{itemCount - items.length} barang lainnya</p>}
        </div>
      )}
      {!!totalAmount && (
        <div className="flex w-full items-center justify-between border-t border-border pt-2 text-xs">
          <span className="text-ink-soft">Total pesanan</span>
          <span className="font-bold text-orange-600">{formatCurrency(totalAmount)}</span>
        </div>
      )}
    </button>
  );
}
