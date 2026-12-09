"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { toast } from "sonner";
import { ArrowLeft, Package, PackageCheck, History, FileText, Box, ImageOff, Clock, User, MapPin, Tag, Truck, RefreshCw, Sparkles, Undo2, Hourglass } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Model3DViewer } from "@/components/Model3DViewer";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { TierBadge } from "@/components/customers/TierBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { FullPageSpinner } from "@/components/ui/Spinner";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/resources/format";
import { ITEM_CATEGORIES, itemCategory, itemDisplayName } from "@/lib/item-category";
import { ItemCategoryBadge } from "@/components/orders/ItemCategoryBadge";
import { PriceBreakdownCard } from "@/components/orders/PriceBreakdownCard";
import { downloadInvoice } from "@/lib/download-invoice";
import { MasterPriceFields } from "@/components/pricing/MasterPriceFields";
import { DesignConfirmCard } from "@/components/orders/DesignConfirmCard";
import { ColorTypeSelect, colorTypeLabel } from "@/components/orders/ColorTypeSelect";
import { DesignSpecs, type DesignJobSpecs, type DesignModelSpecs } from "@/components/orders/DesignSpecs";
import { ModelDownloadButtons, type DownloadFormat } from "@/components/orders/ModelDownloadButtons";
import { ShippingLabelButtons } from "@/components/orders/ShippingLabelButtons";
import { BookCourierPanel, collectionMethodLabel } from "@/components/orders/BookCourierPanel";
import { PrintFileCard } from "@/components/printfiles/PrintFileCard";
import { ReferenceFilesCard } from "@/components/orders/ReferenceFilesCard";
import { formatGrams, lineGrams, orderGrams, unitGrams } from "@/lib/order-weight";

interface OrderStatus {
  Id: number;
  Name: string;
}

interface AIModelPreview {
  Id: string;
  PreviewPath: string | null;
}

interface AIModelFile {
  Id: string;
  FileType: string;
  FilePath: string | null;
}

interface AIJobRef extends DesignJobSpecs {
  Id: string;
  Note: string | null;
  UserId?: string | null;
  /** What the customer typed on the app's prompt screen. */
  Prompt?: string | null;
  Type?: string | null;
  UploadedImageId?: string | null;
  /** The customer's photos for an image-to-3d design. */
  Images?: { Id: string; FileName: string | null }[];
}

interface AIModel extends DesignModelSpecs {
  Id: string;
  ModelName: string | null;
  Previews?: AIModelPreview[];
  Files?: AIModelFile[];
  Job?: AIJobRef | null;
  /** The design's file type: STL (satu warna) or 3MF (multicolor). */
  DownloadFormats?: DownloadFormat[];
}

interface OrderItem {
  Id: string;
  Quantity: number | null;
  UnitPrice: number | null;
  /** Jasa edit the store priced for this design (once per line); a decimal string from the API. */
  EditServiceFee?: number | string | null;
  MaterialId: number | null;
  PrintProfileId: number | null;
  ProductId?: string | null;
  AIModel?: AIModel | null;
  Product?: { ProductName: string | null; Weight?: number | null } | null;
  Material?: { Name: string | null } | null;
  PrintProfile?: { Name: string | null } | null;
  WeightGrams?: number | null;
  /** The customer's description for this item (AI designs, from the cart). */
  Notes?: string | null;
  /** SINGLE | MULTI — set by the seller on a Pesanan Custom. */
  ColorType?: string | null;
}

interface StatusHistoryEntry {
  Id: number;
  StatusId: number;
  Remarks: string | null;
  CreatedAt: string | null;
}

interface CustomerUser {
  FullName: string | null;
  Email: string | null;
  Phone: string | null;
  WhatsappNumber: string | null;
  UserLevel?: string | null;
}

interface OrderCustomer {
  Id: string;
  UserId?: string | null;
  CompanyName: string | null;
  User?: CustomerUser | null;
}

interface OrderMerchant {
  Id: string;
  FullName: string | null;
  Email: string | null;
  Phone: string | null;
  WhatsappNumber: string | null;
  Company?: { Id: string; Name: string | null } | null;
  Branch?: { Id: string; Name: string | null } | null;
}

interface AddressRegion {
  Id: number;
  Name: string;
}

interface ShippingAddress {
  Id: string;
  RecipientName: string | null;
  Phone: string | null;
  Address: string | null;
  PostalCode: string | null;
  City?: AddressRegion | null;
  Province?: AddressRegion | null;
}

interface PaymentSummary {
  Id: string;
  Status: string | null;
}

interface ShipmentMethodInfo {
  Id: number;
  Name: string | null;
  Provider: string | null;
  ShippingType: string | null;
}

interface ShipmentServiceInfo {
  Id: number;
  ServiceName: string | null;
  ServiceCategory: string | null;
  EstimatedDelivery: string | null;
}

interface ShipmentInfo {
  Id: string;
  ShipmentType: string | null;
  CourierCompany: string | null;
  CourierType: string | null;
  CourierServiceName: string | null;
  ShippingCost: number | null;
  PackageWeight: number | null;
  Status: string | null;
  TrackingNumber: string | null;
  /** Set once the seller booked the courier with Biteship ("Pesan Kurir"). */
  BiteshipOrderId?: string | null;
  /** How the parcel reaches the courier: "pickup" | "drop_off" (chosen when booking). */
  CollectionMethod?: string | null;
  ShippingMethod?: ShipmentMethodInfo | null;
  ShippingService?: ShipmentServiceInfo | null;
}

interface TrackingHistoryEntry {
  status?: string | null;
  note?: string | null;
  updated_at?: string | null;
  service_type?: string | null;
  /** The courier's photos for this step (proof of pickup / delivery). */
  images?: string[];
}

interface TrackingResult {
  status: string;
  biteshipStatus: string;
  history: TrackingHistoryEntry[];
}

interface OrderDetail {
  Id: string;
  OrderNumber: string | null;
  CustomerId: string | null;
  StatusId: number | null;
  TotalAmount: number | null;
  SubtotalAmount?: number | null;
  DiscountAmount?: number | null;
  TaxAmount?: number | null;
  SellerFeeAmount?: number | null;
  MerchantServiceFeePercent?: number | null;
  MerchantServiceFeeAmount?: number | null;
  MerchantTaxAmount?: number | null;
  PlatformDiscountAmount?: number | null;
  /** Packing the customer picked at checkout (Master Biaya Packing) — the fee is the seller's. */
  PackingName?: string | null;
  PackingFeeAmount?: number | null;
  /** Whole-package grams, set here by the merchant — drives the courier quote. */
  PackageWeight?: number | null;
  /** AI-design order from the cart waiting for the store to confirm its weight/price. */
  AwaitingMerchantConfirmation?: boolean | null;
  Notes: string | null;
  Rating: number | null;
  RatingNotes: string | null;
  /** Given by Rating Otomatis, not the customer. */
  AutoRated?: boolean;
  CreatedAt: string | null;
  Status: OrderStatus | null;
  Items?: OrderItem[];
  StatusHistories?: StatusHistoryEntry[];
  Customer?: OrderCustomer | null;
  Merchant?: OrderMerchant | null;
  ShippingAddress?: ShippingAddress | null;
  Payments?: PaymentSummary[];
  Shipments?: ShipmentInfo[];
  /** Batas Kirim Seller: until when the seller has to book the courier / mark it ready (null when not waiting on the seller). */
  ShipDeadlineAt?: string | null;
  ShipOverdue?: boolean;
  /** What the seller still has to do before the deadline. */
  ShipStage?: "READY" | "SHIP" | "BOOK" | "PICKUP" | "DROP_OFF" | null;
  /** Pengembalian the customer asked for (handled in the Pengembalian menu). */
  Return?: { Id: string; Status: string; StatusLabel?: string; Reason: string; Description: string } | null;
  /** Ready-to-print files the customer sent from the app's chat. */
  PrintFiles?: {
    Id: string;
    FileName: string;
    FileSize: number;
    MaterialName: string | null;
    Quantity: number;
    Notes: string | null;
    EditServiceRequested?: boolean | null;
    Images?: { Id: string }[];
  }[];
}

/** Mirrors flutter_meshy1's shippingCategoryLabel() so the merchant and
 * customer see the same category name for a shipment. */
function shippingCategoryLabel(shippingType: string | null | undefined): string {
  switch ((shippingType ?? "").toUpperCase()) {
    case "INSTANT_SHIPMENT":
      return "Instan";
    case "REGULAR_SHIPMENT":
      return "Reguler";
    case "REGULAR_CARGO_SHIPMENT":
      return "Kargo";
    case "INTERNATIONAL_CARGO_SHIPMENT":
      return "Internasional";
    case "INTERNAL_SHIPMENT":
      return "Internal";
    default:
      return "Lainnya";
  }
}

/** Batas Kirim Seller: what the seller still has to do (backend orderShipDeadline.service stageOf). */
const SHIP_STAGE_ACTIONS: Record<NonNullable<OrderDetail["ShipStage"]>, string> = {
  READY: "Tandai pesanan siap diambil",
  SHIP: "Tandai pesanan dikirim",
  BOOK: "Pesan kurir di bagian Pengiriman",
  PICKUP: "Kurir sudah dipesan — siapkan paket untuk dijemput kurir",
  DROP_OFF: "Kurir sudah dipesan dengan antar ke agen — bawa paket ke agen kurir",
};

export default function OrderDetailPage() {
  const { isAdmin } = useAuth();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orderId = params.id;

  const { data, isLoading, mutate } = useSWR(["orders", orderId], () =>
    apiFetch<OrderDetail>(`orders/${orderId}`),
  );
  const { data: statusesData } = useSWR(["order-statuses", "all"], () =>
    apiFetch<OrderStatus[]>("order-statuses", { query: { limit: 200 } }),
  );

  const [nextStatusId, setNextStatusId] = useState<string>("");
  const [updating, setUpdating] = useState(false);
  const [expiredPreviews, setExpiredPreviews] = useState<Set<string>>(new Set());
  // Print weight per item + material → price from the admin's Master Harga.
  const [itemWeightInput, setItemWeightInput] = useState<string>("");
  const [materialInput, setMaterialInput] = useState<string>("");
  const [colorTypeInput, setColorTypeInput] = useState<string>("");
  const [weightInput, setWeightInput] = useState<string>("");
  const [updatingPrice, setUpdatingPrice] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [shipping, setShipping] = useState(false);
  const [pickingUp, setPickingUp] = useState(false);
  const [tracking, setTracking] = useState<Record<string, TrackingResult>>({});
  const [trackingLoading, setTrackingLoading] = useState<Record<string, boolean>>({});

  // Keep the pricing fields synced with the fetched order — re-runs after
  // mutate() too, so a successful save shows the newly-saved values back.
  const firstItem = data?.data.Items?.length === 1 ? data.data.Items[0] : undefined;
  useEffect(() => {
    const itemGrams = firstItem?.WeightGrams;
    setItemWeightInput(itemGrams != null && itemGrams > 0 ? String(itemGrams) : "");
    setMaterialInput(firstItem?.Material?.Name ?? "");
    setColorTypeInput(firstItem?.ColorType ?? firstItem?.AIModel?.Job?.ColorPreference ?? "");
    const grams = data?.data.PackageWeight;
    setWeightInput(grams != null && grams > 0 ? String(grams) : "");
  }, [firstItem?.WeightGrams, firstItem?.Material?.Name, firstItem?.ColorType, firstItem?.AIModel?.Job?.ColorPreference, data?.data.PackageWeight]);

  if (isLoading || !data) return <FullPageSpinner />;

  const order = data.data;
  const statuses = statusesData?.data ?? [];
  const statusName = (id: number | null) => statuses.find((s) => s.Id === id)?.Name ?? `#${id}`;
  const models = (order.Items ?? []).map((item) => item.AIModel).filter((m): m is AIModel => Boolean(m));
  // File referensi toko — File Siap Print / File Via Prompt orders only.
  const takesReferenceFiles =
    (order.Items ?? []).length === 0 ||
    (order.Items ?? []).some((item) => {
      const category = itemCategory(item, order.Customer?.UserId);
      return category === ITEM_CATEGORIES.PRINT_FILE || category === ITEM_CATEGORIES.PROMPT;
    });
  // Once a payment is PAID, the customer already paid this exact amount —
  // changing it afterwards would no longer match what was actually charged
  // (see api-meshy's PaymentController.createCheckout, which locks the
  // amount in when the DOKU checkout is created), so price editing is locked from here on.
  const isPaid = (order.Payments ?? []).some((p) => p.Status === "PAID");
  // Marketplace-product orders already know their weight (product weight ×
  // qty), so the merchant only has to fill it in for quote/custom orders.
  const hasProductItems = (order.Items ?? []).some((item) => item.ProductId);
  // A single design / custom item needs the seller's jenis warna (a product has its own).
  const needsColorType = (order.Items ?? []).length === 1 && !order.Items![0].ProductId;

  const handleDownloadInvoice = async () => {
    setDownloadingInvoice(true);
    try {
      await downloadInvoice(order.Id, order.OrderNumber);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengunduh invoice.");
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const updateStatus = async () => {
    if (!nextStatusId) return;
    setUpdating(true);
    try {
      await apiFetch(`orders/${orderId}`, { method: "PUT", json: { StatusId: Number(nextStatusId) } });
      toast.success("Status pesanan berhasil diperbarui");
      setNextStatusId("");
      mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal memperbarui status.");
    } finally {
      setUpdating(false);
    }
  };

  const updatePrice = async () => {
    const itemGrams = Number(itemWeightInput);
    if (!materialInput || !(itemGrams > 0)) {
      toast.error("Pilih bahan dan isi berat cetak per item.");
      return;
    }
    if (needsColorType && !colorTypeInput) {
      toast.error("Pilih jenis warna: satu warna atau multicolor.");
      return;
    }
    const grams = weightInput ? Number(weightInput) : null;
    if (grams !== null && (Number.isNaN(grams) || grams <= 0)) {
      toast.error("Berat paket harus berupa angka gram lebih dari 0.");
      return;
    }
    if (grams === null && !hasProductItems) {
      toast.error("Isi berat paket (gram) — dipakai untuk menghitung ongkos kirim pelanggan.");
      return;
    }
    setUpdatingPrice(true);
    try {
      await apiFetch(`orders/${orderId}`, {
        method: "PUT",
        json: {
          ItemWeightGrams: itemGrams,
          MaterialName: materialInput,
          ...(needsColorType ? { ColorType: colorTypeInput } : {}),
          ...(grams !== null ? { PackageWeight: Math.round(grams) } : {}),
        },
      });
      toast.success("Harga pesanan berhasil disimpan");
      mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal menyimpan harga.");
    } finally {
      setUpdatingPrice(false);
    }
  };

  // Backend's GET /shipments/:id/track already scopes access to the
  // requester (merchant → only their own orders, admin → any order), so no
  // role check is needed here — this button behaves correctly for both.
  const markShipped = async () => {
    setShipping(true);
    try {
      await apiFetch(`orders/${orderId}/ship`, { method: "POST", json: {} });
      toast.success("Pesanan ditandai sedang dikirim");
      mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal menandai pesanan dikirim.");
    } finally {
      setShipping(false);
    }
  };

  // "Ambil di Toko": the customer collected it — the order is completed and the customer asked to rate it.
  const markPickedUp = async () => {
    setPickingUp(true);
    try {
      await apiFetch(`orders/${orderId}/picked-up`, { method: "POST", json: {} });
      toast.success("Pesanan ditandai sudah diambil dan selesai");
      mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal menandai pesanan sudah diambil.");
    } finally {
      setPickingUp(false);
    }
  };

  const trackShipment = async (shipmentId: string) => {
    setTrackingLoading((prev) => ({ ...prev, [shipmentId]: true }));
    try {
      const res = await apiFetch<TrackingResult>(`shipments/${shipmentId}/track`);
      setTracking((prev) => ({ ...prev, [shipmentId]: res.data }));
      mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal melacak pengiriman.");
    } finally {
      setTrackingLoading((prev) => ({ ...prev, [shipmentId]: false }));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Kembali">
          <ArrowLeft className="size-4.5" />
        </Button>
        <div>
          <h1 className="text-lg font-extrabold text-ink">{order.OrderNumber ?? `Pesanan #${order.Id.slice(0, 8)}`}</h1>
          <p className="text-xs text-ink-soft">Dibuat {formatDate(order.CreatedAt)}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {isPaid && (
            <Button variant="outline" size="sm" loading={downloadingInvoice} onClick={handleDownloadInvoice}>
              <FileText className="size-4" /> Unduh Invoice
            </Button>
          )}
          <Badge tone="info">{order.Status?.Name ?? "-"}</Badge>
        </div>
      </div>

      {order.ShipDeadlineAt && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
            order.ShipOverdue ? "border-error/40 bg-error/5" : "border-brand-orange/30 bg-brand-orange/5"
          }`}
        >
          <Hourglass className={`mt-0.5 size-5 shrink-0 ${order.ShipOverdue ? "text-error" : "text-brand-orange"}`} />
          <div>
            <p className="font-bold text-ink">
              {order.ShipOverdue ? "Pesanan melewati batas kirim" : "Batas kirim"}: {formatDateTime(order.ShipDeadlineAt)}
            </p>
            <p className="text-ink-soft">
              {SHIP_STAGE_ACTIONS[order.ShipStage ?? "BOOK"]}
              {order.ShipOverdue ? " sekarang — customer sudah menunggu melewati batas waktu." : " sebelum batas waktu ini."}
            </p>
          </div>
        </div>
      )}

      {order.Return && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-orange/30 bg-brand-orange/5 p-4 text-sm">
          <div>
            <p className="font-bold text-ink">Pengembalian: {order.Return.StatusLabel ?? order.Return.Status}</p>
            <p className="text-ink-soft">
              {order.Return.Reason} — {order.Return.Description}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.push("/dashboard/returns")}>
            <Undo2 className="size-4" /> Buka Pengembalian
          </Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan Pesanan</CardTitle>
            </CardHeader>
            <CardBody className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-ink-soft">Total</p>
                <p className="mt-0.5 font-bold text-ink">{formatCurrency(order.TotalAmount)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-ink-soft">Pelanggan</p>
                <p className="mt-0.5 font-bold text-ink">
                  {order.Customer?.User?.FullName ?? order.Customer?.CompanyName ?? "-"}
                </p>
              </div>
              {isAdmin && (
                <div>
                  <p className="text-xs font-semibold text-ink-soft">Seller</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {order.Merchant?.Branch?.Name ?? order.Merchant?.Company?.Name ?? order.Merchant?.FullName ?? "-"}
                  </p>
                  {(order.Merchant?.Company?.Name || order.Merchant?.Phone || order.Merchant?.WhatsappNumber) && (
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {order.Merchant?.Branch?.Name && order.Merchant.Company?.Name}
                      {order.Merchant?.Branch?.Name && order.Merchant.Company?.Name && " · "}
                      {order.Merchant?.Phone ?? order.Merchant?.WhatsappNumber}
                    </p>
                  )}
                </div>
              )}
              {order.Rating != null && (
                <div>
                  <p className="text-xs font-semibold text-ink-soft">Rating</p>
                  <p className="mt-0.5 text-ink">
                    {order.Rating} / 5 {order.AutoRated && <Badge tone="neutral">Otomatis oleh sistem</Badge>}
                  </p>
                </div>
              )}
              {order.Rating != null && order.RatingNotes && (
                <div className="col-span-2">
                  <p className="text-xs font-semibold text-ink-soft">Komentar Pelanggan</p>
                  <p className="mt-0.5 whitespace-pre-line text-ink">{order.RatingNotes}</p>
                </div>
              )}
              {order.PackingName && (
                <div className="col-span-2">
                  <p className="text-xs font-semibold text-ink-soft">Packing dipilih customer</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-ink">
                    <PackageCheck className="size-4 text-brand-purple" />
                    {order.PackingName}
                    {Number(order.PackingFeeAmount) > 0 && (
                      <span className="font-normal text-ink-soft">· {formatCurrency(Number(order.PackingFeeAmount))}</span>
                    )}
                  </p>
                </div>
              )}
              {order.Notes && (
                <div className="col-span-2">
                  <p className="text-xs font-semibold text-ink-soft">Catatan</p>
                  <p className="mt-0.5 text-ink">{order.Notes}</p>
                </div>
              )}
            </CardBody>
          </Card>

          {models.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Box className="size-4" /> Hasil Generate 3D
                </CardTitle>
              </CardHeader>
              <CardBody className="flex flex-col gap-5">
                {models.map((model) => {
                  // File Via Prompt only — a legacy custom order's placeholder model carries someone else's prompt.
                  const isPromptDesign = itemCategory({ AIModel: model }, order.Customer?.UserId) === ITEM_CATEGORIES.PROMPT;
                  const previewUrl = model.Previews?.[0]?.PreviewPath;
                  const previewExpired = expiredPreviews.has(model.Id);
                  const files = model.Files ?? [];
                  const glbFile = files.find((f) => f.FileType?.toUpperCase() === "GLB");
                  return (
                    <div key={model.Id} className={`flex flex-col gap-3 ${glbFile ? "" : "sm:flex-row"}`}>
                      <div
                        className={`flex shrink-0 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-surface-muted ${
                          glbFile ? "h-80 w-full" : "size-40"
                        }`}
                      >
                        {glbFile ? (
                          <Model3DViewer
                            src={`/api/backend/ai/jobs/files/${glbFile.Id}`}
                            alt={model.ModelName ?? "Hasil 3D"}
                          />
                        ) : previewUrl && !previewExpired ? (
                          // eslint-disable-next-line @next/next/no-img-element -- external, per-signed Meshy CDN URL, not worth Next/Image's remote-pattern config for a single admin page
                          <img
                            src={previewUrl}
                            alt={model.ModelName ?? "Hasil 3D"}
                            className="size-full object-cover"
                            onError={() => setExpiredPreviews((prev) => new Set(prev).add(model.Id))}
                          />
                        ) : previewUrl ? (
                          <>
                            <Clock className="size-6 text-ink-faint" />
                            <p className="px-2 text-center text-[11px] text-ink-faint">Pratinjau kedaluwarsa</p>
                          </>
                        ) : (
                          <ImageOff className="size-6 text-ink-faint" />
                        )}
                      </div>
                      <div className="flex flex-1 flex-col gap-2">
                        <p className="text-sm font-semibold text-ink">{isPromptDesign ? ITEM_CATEGORIES.PROMPT : (model.ModelName ?? "Model 3D")}</p>
                        {isPromptDesign && model.Job && (() => {
                          const job = model.Job;
                          const images = job.Images ?? [];
                          const fromPhoto = job.Type === "image-to-3d" || Boolean(job.UploadedImageId) || images.length > 0;
                          // Image-to-3d jobs store a placeholder instead of a real prompt.
                          const prompt = job.Prompt?.trim() && job.Prompt.trim() !== "Image-to-3D Generation" ? job.Prompt.trim() : null;
                          return (
                            <div className="rounded-xl border border-border bg-surface-muted/60 p-3">
                              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                                <Sparkles className="size-3.5 text-brand-purple" />
                                {fromPhoto ? "Dibuat dari foto customer" : "Prompt dari Customer"}
                              </p>
                              {images.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {images.map((img) => {
                                    const src = `/api/backend/ai/jobs/${job.Id}/images/${img.Id}`;
                                    return (
                                      <a key={img.Id} href={src} target="_blank" rel="noreferrer" title={img.FileName ?? "Gambar referensi"}>
                                        {/* eslint-disable-next-line @next/next/no-img-element -- private file behind the authenticated API proxy */}
                                        <img src={src} alt={img.FileName ?? "Gambar referensi customer"} className="size-24 rounded-lg border border-border object-cover" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                              {fromPhoto && images.length === 0 && (
                                <p className="mt-1 text-xs text-ink-faint">Gambar dari customer tidak tersimpan untuk desain ini (dibuat sebelum fitur ini ada).</p>
                              )}
                              {(prompt || !fromPhoto) && (
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">{prompt ?? "-"}</p>
                              )}
                            </div>
                          );
                        })()}
                        <DesignSpecs job={model.Job} model={model} />
                        {model.Job?.Note && (
                          <div className="rounded-xl border border-brand-purple/20 bg-brand-purple/5 p-3">
                            <p className="text-xs font-semibold text-brand-purple">Catatan dari Customer</p>
                            <p className="mt-1 text-sm text-ink">{model.Job.Note}</p>
                          </div>
                        )}
                        <ModelDownloadButtons jobId={model.Job?.Id} formats={model.DownloadFormats} />
                      </div>
                    </div>
                  );
                })}
              </CardBody>
            </Card>
          )}

          {(order.PrintFiles ?? []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Box className="size-4" /> File Cetak dari Customer
                </CardTitle>
              </CardHeader>
              <CardBody className="grid gap-3 sm:grid-cols-2">
                {order.PrintFiles!.map((f) => (
                  <PrintFileCard
                    key={f.Id}
                    detailedEstimate
                    file={{
                      id: f.Id,
                      fileName: f.FileName,
                      // BIGINT column: may arrive as a string.
                      fileSize: Number(f.FileSize) || null,
                      materialName: f.MaterialName,
                      quantity: f.Quantity,
                      notes: f.Notes,
                      editServiceRequested: f.EditServiceRequested,
                      imageIds: f.Images?.map((img) => img.Id),
                    }}
                  />
                ))}
              </CardBody>
            </Card>
          )}

          {takesReferenceFiles && <ReferenceFilesCard orderId={order.Id} />}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="size-4" /> Item Pesanan
              </CardTitle>
            </CardHeader>
            {order.Items && order.Items.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                      <th className="px-4 py-2.5">Item</th>
                      <th className="px-4 py-2.5">Qty</th>
                      <th className="px-4 py-2.5">Harga Satuan</th>
                      <th className="px-4 py-2.5">Berat</th>
                      <th className="px-4 py-2.5">Material</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.Items.map((item) => {
                      // Orders priced before the backend mirrored the merchant's
                      // price onto their single item still have UnitPrice empty —
                      // that price is the order's subtotal.
                      const unitPrice =
                        item.UnitPrice ??
                        (order.Items!.length === 1 && order.SubtotalAmount != null
                          ? Math.round(order.SubtotalAmount / Math.max(1, item.Quantity ?? 1))
                          : null);
                      return (
                        <tr key={item.Id} className="border-b border-border last:border-0">
                          <td className="px-4 py-2.5 font-semibold text-ink">
                            <span className="mr-2">{itemDisplayName(item)}</span>
                            <ItemCategoryBadge category={itemCategory(item)} />
                            {item.Notes && (
                              <p className="mt-1 max-w-sm whitespace-pre-line rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs font-normal text-ink-soft">
                                <span className="font-semibold text-ink">Deskripsi customer:</span> {item.Notes}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-ink">{item.Quantity ?? "-"}</td>
                          <td className="px-4 py-2.5 text-ink">
                            {unitPrice != null ? formatCurrency(unitPrice) : "-"}
                            {Number(item.EditServiceFee) > 0 ? (
                              <p className="text-xs text-ink-soft">+ Jasa edit {formatCurrency(Number(item.EditServiceFee))}</p>
                            ) : (
                              item.AIModel?.Job?.EditServiceRequested && <p className="text-xs text-ink-faint">Jasa edit: belum diisi</p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-ink">
                            {formatGrams(lineGrams(item))}
                            {unitGrams(item) !== null && (item.Quantity ?? 1) > 1 && (
                              <p className="text-xs text-ink-faint">
                                {formatGrams(unitGrams(item))} × {item.Quantity}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-ink-soft">
                            {item.Material?.Name ?? "-"}
                            {colorTypeLabel(item.ColorType) && <p className="text-xs text-ink-faint">{colorTypeLabel(item.ColorType)}</p>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-surface-muted/40 text-sm">
                      <td className="px-4 py-2.5 font-semibold text-ink" colSpan={3}>
                        Total berat
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-bold text-ink">{formatGrams(orderGrams(order.Items))}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <CardBody>
                <p className="text-sm text-ink-soft">Tidak ada item.</p>
              </CardBody>
            )}
          </Card>

          <PriceBreakdownCard order={order} shippingCost={Number(order.Shipments?.[0]?.ShippingCost) || 0} />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4" /> Riwayat Status
              </CardTitle>
            </CardHeader>
            <CardBody>
              {order.StatusHistories && order.StatusHistories.length > 0 ? (
                <ol className="flex flex-col gap-3">
                  {order.StatusHistories.map((h) => (
                    <li key={h.Id} className="flex gap-3 text-sm">
                      <div className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-purple" />
                      <div>
                        <p className="font-semibold text-ink">{statusName(h.StatusId)}</p>
                        {h.Remarks && <p className="text-ink-soft">{h.Remarks}</p>}
                        <p className="text-xs text-ink-faint">{formatDateTime(h.CreatedAt)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-ink-soft">Belum ada riwayat perubahan status.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="size-4" /> Pelanggan
              </CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-ink">
                    {order.Customer?.User?.FullName ?? order.Customer?.CompanyName ?? "-"}
                  </p>
                  <TierBadge code={order.Customer?.User?.UserLevel} />
                </div>
                {order.Customer?.User?.Email && <p className="text-xs text-ink-soft">{order.Customer.User.Email}</p>}
                {(order.Customer?.User?.Phone || order.Customer?.User?.WhatsappNumber) && (
                  <p className="text-xs text-ink-soft">
                    {order.Customer?.User?.Phone ?? order.Customer?.User?.WhatsappNumber}
                  </p>
                )}
              </div>
              <div className="border-t border-border pt-3">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                  <MapPin className="size-3.5" /> Alamat Pengiriman
                </p>
                {order.ShippingAddress ? (
                  <div className="text-ink-soft">
                    {order.ShippingAddress.RecipientName && (
                      <p className="font-semibold text-ink">{order.ShippingAddress.RecipientName}</p>
                    )}
                    {order.ShippingAddress.Phone && <p>{order.ShippingAddress.Phone}</p>}
                    {order.ShippingAddress.Address && <p>{order.ShippingAddress.Address}</p>}
                    <p>
                      {[order.ShippingAddress.City?.Name, order.ShippingAddress.Province?.Name, order.ShippingAddress.PostalCode]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                ) : (
                  <p className="text-ink-faint">Alamat belum diisi.</p>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Truck className="size-4" /> Pengiriman
              </CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-2 text-sm">
              {order.Shipments && order.Shipments.length > 0 ? (
                order.Shipments.map((shipment) => {
                  const isPickup = shipment.ShipmentType === "PICKUP";
                  return (
                  <div key={shipment.Id} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-ink">
                        {isPickup
                          ? "Ambil di Toko"
                          : `${shipment.CourierCompany || shipment.ShippingMethod?.Name || "-"}${shipment.CourierServiceName ? ` · ${shipment.CourierServiceName}` : ""}`}
                      </p>
                      {isPickup ? (
                        <Badge tone="brand">Pick Up</Badge>
                      ) : (
                        <Badge tone="brand">{shippingCategoryLabel(shipment.ShippingMethod?.ShippingType)}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-soft">
                      Ongkir:{" "}
                      <span className="font-semibold text-ink">
                        {isPickup ? "Gratis (Ambil di Toko)" : formatCurrency(shipment.ShippingCost)}
                      </span>
                      {!isPickup && shipment.PackageWeight != null ? ` · ${shipment.PackageWeight} gram` : ""}
                    </p>
                    {shipment.TrackingNumber && (
                      <p className="text-xs text-ink-soft">No. Resi: {shipment.TrackingNumber}</p>
                    )}
                    <Badge tone={shipment.Status === "DELIVERED" ? "success" : "info"} className="w-fit">
                      {isPickup
                        ? ({ SHIPPED: "Siap Diambil", DELIVERED: "Sudah Diambil" } as Record<string, string>)[shipment.Status ?? ""] ??
                          "Disiapkan"
                        : (shipment.Status ?? "PENDING")}
                    </Badge>
                    {!isPickup && collectionMethodLabel(shipment.CollectionMethod) && (
                      <p className="text-xs text-ink-soft">Serah ke kurir: {collectionMethodLabel(shipment.CollectionMethod)}</p>
                    )}
                    {!isPickup &&
                      (shipment.BiteshipOrderId && shipment.TrackingNumber && !["CANCELLED", "RETURNED"].includes(shipment.Status ?? "") ? (
                        <ShippingLabelButtons orderId={order.Id} orderNumber={order.OrderNumber} />
                      ) : null)}
                    {/* Courier order, paid, not booked yet: the seller books it and picks pickup / drop-off. */}
                    {!isPickup && isPaid && !shipment.BiteshipOrderId && shipment.CourierCompany &&
                      !["CANCELLED", "RETURNED"].includes(shipment.Status ?? "") && (
                        <BookCourierPanel orderId={order.Id} onBooked={() => mutate()} />
                      )}
                    {(isPaid && (shipment.Status ?? "PENDING") === "PENDING" && (isPickup || !!shipment.BiteshipOrderId || !shipment.CourierCompany)) ||
                    (isPickup && isPaid && !["DELIVERED", "CANCELLED", "RETURNED"].includes(shipment.Status ?? "")) ? (
                      <div className="flex flex-wrap gap-2">
                        {(shipment.Status ?? "PENDING") === "PENDING" && (
                          <Button size="sm" variant={isPickup ? "outline" : "primary"} className="w-fit" onClick={markShipped} loading={shipping}>
                            {isPickup ? "Tandai Siap Diambil" : "Tandai Sudah Dikirim"}
                          </Button>
                        )}
                        {/* Ambil di Toko: handing it over completes the order and asks the customer for a rating. */}
                        {isPickup && (
                          <Button size="sm" className="w-fit" onClick={markPickedUp} loading={pickingUp}>
                            <PackageCheck className="size-4" /> Tandai Sudah Diambil
                          </Button>
                        )}
                      </div>
                    ) : null}
                    {!isPickup && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-fit"
                        onClick={() => trackShipment(shipment.Id)}
                        loading={trackingLoading[shipment.Id]}
                      >
                        <RefreshCw className="size-3.5" /> Lacak Pengiriman
                      </Button>
                    )}
                    {tracking[shipment.Id] && (
                      <div className="mt-1 flex flex-col gap-2 border-t border-border pt-2">
                        <p className="text-xs font-semibold text-ink-soft">
                          Status Biteship: <span className="text-ink">{tracking[shipment.Id].biteshipStatus}</span>
                        </p>
                        {tracking[shipment.Id].history.length > 0 ? (
                          <ol className="flex flex-col gap-2">
                            {tracking[shipment.Id].history.map((h, idx) => (
                              <li key={idx} className="flex gap-2 text-xs">
                                <div className="mt-1 size-1.5 shrink-0 rounded-full bg-brand-purple" />
                                <div>
                                  <p className="font-semibold text-ink">{h.note || h.status || "-"}</p>
                                  {h.updated_at && <p className="text-ink-faint">{formatDateTime(h.updated_at)}</p>}
                                  {(h.images ?? []).map((url) => (
                                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mt-1.5 block w-fit" title="Buka foto kurir">
                                      <img src={url} alt="Foto dari kurir" loading="lazy" className="h-48 w-36 rounded-lg border border-border object-cover" />
                                    </a>
                                  ))}
                                </div>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-xs text-ink-faint">Belum ada riwayat perjalanan dari kurir.</p>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })
              ) : (
                <p className="text-xs text-ink-faint">Pelanggan belum memilih jasa kirim.</p>
              )}
            </CardBody>
          </Card>

          {order.AwaitingMerchantConfirmation && !isPaid ? (
            <DesignConfirmCard orderId={order.Id} items={order.Items ?? []} onConfirmed={() => mutate()} />
          ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tag className="size-4" /> Atur Harga
              </CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-3">
              {isPaid ? (
                <>
                  <p className="text-sm font-bold text-ink">{formatCurrency(order.TotalAmount)}</p>
                  {order.PackageWeight ? (
                    <p className="text-xs text-ink-soft">Berat paket: {order.PackageWeight} gram</p>
                  ) : null}
                  <p className="text-xs text-ink-soft">
                    Pesanan ini sudah dibayar pelanggan sesuai harga di atas — harga tidak dapat diubah lagi.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-ink-soft">
                    {(order.TotalAmount ?? 0) <= 0
                      ? "Pelanggan menunggu harga ini sebelum bisa melanjutkan ke pembayaran & pengiriman."
                      : "Pelanggan sudah bisa melihat harga ini dan melanjutkan ke pembayaran."}
                  </p>
                  {(order.Items ?? []).length === 1 ? (
                    <>
                      <MasterPriceFields
                        idPrefix="order-price"
                        material={materialInput}
                        onMaterial={setMaterialInput}
                        weight={itemWeightInput}
                        onWeight={setItemWeightInput}
                        quantity={Math.max(1, order.Items![0].Quantity ?? 1)}
                      />
                      {needsColorType && (
                        <ColorTypeSelect id="order-price-color" value={colorTypeInput} onChange={setColorTypeInput} />
                      )}
                      <p className="text-xs text-ink-soft">
                        Harga dihitung dari Master Harga admin; diskon membership pelanggan dipotong otomatis dan PPN ditambahkan ke tagihan customer. Fee transaksi dan admin fee dipotong dari hasil jualan Anda.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-ink-soft">Harga pesanan berisi beberapa item mengikuti harga masing-masing item.</p>
                  )}
                  <label className="mt-1 text-xs font-semibold text-ink">
                    Berat paket (gram){hasProductItems ? " — opsional" : ""}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    placeholder={hasProductItems ? "Kosongkan untuk memakai berat produk" : "Contoh: 500"}
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                  />
                  <p className="text-xs text-ink-soft">
                    Termasuk kemasan. Dipakai untuk menghitung ongkos kirim — pelanggan tidak mengisi berat sendiri.
                  </p>
                  <Button
                    onClick={updatePrice}
                    loading={updatingPrice}
                    disabled={(order.Items ?? []).length !== 1 || !materialInput || !itemWeightInput || (needsColorType && !colorTypeInput)}
                  >
                    {(order.TotalAmount ?? 0) <= 0 ? "Kirim Harga" : "Simpan Perubahan"}
                  </Button>
                </>
              )}
            </CardBody>
          </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-4" /> Ubah Status
              </CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-3">
              <Select value={nextStatusId} onChange={(e) => setNextStatusId(e.target.value)}>
                <option value="">Pilih status baru...</option>
                {statuses.map((s) => (
                  <option key={s.Id} value={s.Id}>
                    {s.Name}
                  </option>
                ))}
              </Select>
              <Button onClick={updateStatus} loading={updating} disabled={!nextStatusId}>
                Perbarui Status
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
