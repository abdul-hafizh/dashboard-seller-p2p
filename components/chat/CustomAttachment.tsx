"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { ChevronRight, ImageOff, Package, Receipt } from "lucide-react";
import { Attachment as DefaultAttachment, type AttachmentProps } from "stream-chat-react";
import type { Attachment as StreamAttachment } from "stream-chat";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatCurrency, toPublicAssetUrl } from "@/lib/resources/format";
import { orderDisplay, type OrderDisplaySource } from "@/lib/order-display";
import { Modal } from "@/components/ui/Modal";
import { PrintFileCard } from "@/components/printfiles/PrintFileCard";
import { QuoteCard } from "@/components/chat/QuoteCard";

/** `stream-chat`'s `Attachment` type carries no custom fields by default
 * (`CustomAttachmentData` is an empty interface) — this widens it locally for
 * the `PRODUCT_LINK`/`ORDER_LINK` fields this app actually sends. Exported so
 * `ShareActions` (which constructs these when sending) can reuse the same
 * shape instead of re-declaring it. */
export type LinkAttachment = StreamAttachment & {
  productId?: string;
  productName?: string;
  thumbnailPath?: string | null;
  price?: number;
  orderId?: string;
  orderNumber?: string;
  totalAmount?: number;
  /** ORDER_LINK only, on cards sent after they were added: the order's
   * product/design name (the picture reuses `thumbnailPath`). */
  title?: string;
  /** ORDER_LINK from newer app versions: a snapshot of the order when sent
   * (its total to pay is `payableAmount`, without shipping). */
  statusLabel?: string;
  orderDate?: string | null;
  items?: { name?: string; quantity?: number; price?: number }[];
  itemCount?: number;
  /** PRINT_FILE (a ready-to-print file sent from the app — stored on our
   * API server, not on Stream). */
  printFileId?: string;
  fileName?: string;
  fileSize?: number;
  materialName?: string | null;
  quantity?: number;
  notes?: string | null;
  editServiceRequested?: boolean;
  imageIds?: string[];
  /** CUSTOM_QUOTE (a penawaran from Pesanan Custom). */
  quoteId?: string;
  quoteNumber?: string;
  revision?: number;
  payableAmount?: number;
  fileNames?: string[];
  colorType?: string | null;
};

/** Renders `PRODUCT_LINK`/`ORDER_LINK` attachments (sent from this dashboard's
 * [ShareActions] or from the Flutter customer app) as tappable cards, and
 * falls back to the SDK's own `Attachment` for everything else (images,
 * files, link previews, ...). Installed via `ComponentProvider` in
 * `app/dashboard/chat/page.tsx`. */
const CUSTOM_TYPES = new Set(["PRODUCT_LINK", "ORDER_LINK", "PRINT_FILE", "CUSTOM_QUOTE"]);

export function CustomAttachment(props: AttachmentProps) {
  const linkAttachments = props.attachments.filter((a): a is LinkAttachment =>
    CUSTOM_TYPES.has(String((a as StreamAttachment).type)),
  );
  const rest = props.attachments.filter((a) => !linkAttachments.includes(a as LinkAttachment));

  if (linkAttachments.length === 0) return <DefaultAttachment {...props} />;

  return (
    <div className="flex flex-col gap-2">
      {linkAttachments.map((a, i) =>
        a.type === "PRODUCT_LINK" ? (
          <ProductLinkCard key={i} attachment={a} />
        ) : a.type === "CUSTOM_QUOTE" ? (
          a.quoteId ? (
            <QuoteCard
              key={i}
              quoteId={a.quoteId}
              quoteNumber={a.quoteNumber}
              revision={a.revision}
              payableAmount={a.payableAmount}
              summary={[a.fileNames?.join(", "), a.materialName, a.quantity ? `${a.quantity} pcs` : null].filter(Boolean).join(" · ")}
            />
          ) : null
        ) : a.type === "PRINT_FILE" ? (
          a.printFileId ? (
            <PrintFileCard
              key={i}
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
          ) : null
        ) : (
          <OrderLinkCard key={i} attachment={a} />
        ),
      )}
      {rest.length > 0 && <DefaultAttachment {...props} attachments={rest} />}
    </div>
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

function ProductLinkCard({ attachment }: { attachment: LinkAttachment }) {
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
          {price !== undefined && <p className="text-xs font-semibold text-orange-600">{formatCurrency(price)}</p>}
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
                {product.Price !== undefined && (
                  <p className="text-sm font-semibold text-orange-600">{formatCurrency(product.Price)}</p>
                )}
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

function OrderLinkCard({ attachment }: { attachment: LinkAttachment }) {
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

  // Cards sent before title/thumbnailPath were added to ORDER_LINK carry
  // neither, so look the order up to label them. Same SWR key as the order
  // detail page, so opening the order afterwards reuses this fetch. A viewer
  // who can't access the order (403) just keeps the number + icon.
  const needsLookup = !!orderId && !attachment.title;
  const { data } = useSWR(needsLookup ? ["orders", orderId] : null, () =>
    apiFetch<OrderDisplaySource>(`orders/${orderId}`),
  );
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
