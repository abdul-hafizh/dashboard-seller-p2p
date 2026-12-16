"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Download,
  Wallet,
  Receipt,
  PackageCheck,
  Boxes,
  CircleCheck,
  CircleX,
  Star,
  TicketPercent,
  Percent,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { formatCurrency, formatDateTime } from "@/lib/resources/format";
import type { ItemCategory } from "@/lib/item-category";
import { ItemCategoryBadge } from "@/components/orders/ItemCategoryBadge";
import { ReportTabs } from "@/components/reports/ReportTabs";
import { formatGrams } from "@/lib/order-weight";
import { storeName, type MerchantRow } from "@/components/merchants/merchant-ui";

interface SalesItem {
  Id: string;
  Name: string;
  /** Barang Jadi | File Via Prompt | File Siap Print */
  Category: ItemCategory;
  Type: "PRODUCT" | "CUSTOM";
  Material: string | null;
  /** Master Item Code of the line (material × unit weight range in Master Harga), null when none. */
  ItemCode?: string | null;
  ItemCodeName?: string | null;
  Quantity: number;
  UnitPrice: number;
  LineTotal: number;
  /** Jasa edit of the line (once, not per unit), on top of LineTotal. */
  EditServiceFee?: number;
  /** Grams of one unit, and of the line (unit × qty). */
  UnitWeightGrams: number | null;
  WeightGrams: number | null;
}

interface SalesRow {
  Id: string;
  OrderNumber: string | null;
  Status: { Id: number; Name: string; ColorCode: string | null } | null;
  Seller: { Id: string; StoreName: string };
  Customer: { Name: string | null; Phone: string | null; Email: string | null } | null;
  Items: SalesItem[];
  ItemCount: number;
  /** All lines' grams. */
  TotalWeightGrams: number | null;
  SubtotalAmount: number;
  /** Jasa edit in SubtotalAmount — never discounted. */
  EditServiceAmount?: number;
  /** Membership discount: only from the 3D products' price (DiscountBase). */
  DiscountAmount: number;
  DiscountBase?: number | null;
  /** Part of the order (jasa edit, produk jadi) is left out of the discount. */
  DiscountPartial?: boolean;
  DiscountLabel?: string | null;
  TaxAmount: number;
  AppFeeAmount: number;
  /** Promo diskon dari pusat (Promosi), paid by Petope — null = none. */
  Promo: { Id: number | null; Title: string | null; Amount: number } | null;
  ShippingCost: number;
  PackingFeeAmount?: number;
  TotalAmount: number;
  PaidAmount: number;
  PaymentMethod: string | null;
  Shipping: { Type: "PICKUP" | "COURIER"; Courier: string | null; TrackingNumber: string | null; Status: string | null } | null;
  Dates: {
    OrderedAt: string | null;
    PaidAt: string | null;
    ShippedAt: string | null;
    ReceivedAt: string | null;
    CompletedAt: string | null;
    CancelledAt: string | null;
  };
  Rating: number | null;
  RatingNotes: string | null;
}

interface SalesSummary {
  TotalOrders: number;
  PaidOrders: number;
  CompletedOrders: number;
  PendingOrders: number;
  CancelledOrders: number;
  Revenue: number;
  /** Items + jasa edit, before the membership discount. */
  GrossSales: number;
  EditService?: number;
  MemberDiscount?: number;
  ItemsSold: number;
  WeightSoldGrams?: number;
  AvgRating: number | null;
  RatedOrders: number;
  PromoOrders?: number;
  PromoDiscount?: number;
}

const STATUS_OPTIONS = [
  { value: "", label: "Semua status" },
  { value: "2", label: "Menunggu Pembayaran" },
  { value: "3", label: "Diproses" },
  { value: "4", label: "Selesai" },
  { value: "5", label: "Dibatalkan" },
];

const STATUS_LABEL: Record<string, { label: string; tone: "warning" | "info" | "success" | "error" | "neutral" }> = {
  PENDING_PAYMENT: { label: "Menunggu Bayar", tone: "warning" },
  PROCESSING: { label: "Diproses", tone: "info" },
  COMPLETED: { label: "Selesai", tone: "success" },
  CANCELLED: { label: "Dibatalkan", tone: "error" },
};

const pad = (n: number) => String(n).padStart(2, "0");
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function defaultRange() {
  const now = new Date();
  return { from: toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)), to: toDateInput(now) };
}

function buildQuery(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  return q.toString();
}

function DateCell({ value, empty = "-" }: { value: string | null; empty?: string }) {
  return <span className={value ? "text-ink" : "text-ink-faint"}>{value ? formatDateTime(value) : empty}</span>;
}

/** Customer's 1–5 star rating of the order, with their review underneath. */
function RatingCell({ rating, notes }: { rating: number | null; notes: string | null }) {
  if (rating == null) return <span className="text-ink-faint">Belum dinilai</span>;
  return (
    <div>
      <div className="flex items-center gap-0.5" aria-label={`Rating ${rating} dari 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className={n <= rating ? "size-3.5 fill-amber-400 text-amber-400" : "size-3.5 text-border"} />
        ))}
        <span className="ml-1 font-semibold text-ink">{rating}</span>
      </div>
      {notes && (
        <p className="mt-1 line-clamp-2 text-ink-soft" title={notes}>
          {notes}
        </p>
      )}
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
        <Icon className="size-4 text-brand-purple" /> {label}
      </div>
      <p className="mt-1.5 text-lg font-extrabold text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-ink-faint">{hint}</p>}
    </div>
  );
}

/**
 * Laporan Penjualan — per order: seller, customer, products with prices and
 * the order / paid / shipped / received dates. Merchants see their own
 * sales (scoped server-side), super admin all sellers with a seller filter.
 */
export default function SalesReportPage() {
  const { isAdmin } = useAuth();
  const [from, setFrom] = useState(() => defaultRange().from);
  const [to, setTo] = useState(() => defaultRange().to);
  const [statusId, setStatusId] = useState("");
  const [shipping, setShipping] = useState("");
  const [promo, setPromo] = useState("");
  const [merchantId, setMerchantId] = useState("");
  const [merchantLabel, setMerchantLabel] = useState("");
  // What's typed in the seller filter — searched on the server (store, name, email).
  const [merchantQuery, setMerchantQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filters = { from, to, statusId, shipping, promo, merchantId: isAdmin ? merchantId : "", search };

  const { data, isLoading, error } = useSWR(["sales-report", page, JSON.stringify(filters)], () =>
    apiFetch<SalesRow[]>("reports/sales", { query: { ...filters, page, limit: 20 } }),
  );
  const { data: merchants, isLoading: merchantsLoading } = useSWR(
    isAdmin ? ["sales-merchant-options", merchantQuery] : null,
    () => apiFetch<MerchantRow[]>("admin/merchants", { query: { status: "approved", limit: 100, search: merchantQuery || undefined } }),
    { keepPreviousData: true },
  );
  const merchantOptions = (merchants?.data ?? [])
    .map((m) => {
      const label = storeName(m) || m.FullName || m.Email || m.Id;
      return { value: m.Id, label, hint: [m.FullName !== label && m.FullName, m.Email].filter(Boolean).join(" · ") };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  const rows = data?.data ?? [];
  const pagination = data?.pagination;
  const summary = data?.meta?.summary as SalesSummary | undefined;
  const exportHref = `/api/backend/reports/sales/export?${buildQuery(filters)}`;

  const changeFilter = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <ReportTabs />
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-extrabold text-ink">Laporan Penjualan</h1>
            <p className="mt-0.5 text-xs text-ink-soft">
              {isAdmin
                ? "Detail penjualan semua seller: produk, harga, dan tanggal order, bayar, kirim, serta terima."
                : "Detail penjualan toko kamu: produk, harga, dan tanggal order, bayar, kirim, serta terima."}
            </p>
          </div>
          <a href={exportHref} download>
            <Button variant="outline" size="sm" type="button">
              <Download className="size-4" /> Ekspor Excel
            </Button>
          </a>
        </div>

        <div className={`grid gap-3 p-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-7" : "lg:grid-cols-6"}`}>
          <div>
            <FieldLabel htmlFor="sr-from">Dari tanggal</FieldLabel>
            <Input id="sr-from" type="date" value={from} max={to || undefined} onChange={(e) => changeFilter(setFrom)(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="sr-to">Sampai tanggal</FieldLabel>
            <Input id="sr-to" type="date" value={to} min={from || undefined} onChange={(e) => changeFilter(setTo)(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="sr-status">Status</FieldLabel>
            <Select id="sr-status" value={statusId} onChange={(e) => changeFilter(setStatusId)(e.target.value)}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="sr-ship">Pengiriman</FieldLabel>
            <Select id="sr-ship" value={shipping} onChange={(e) => changeFilter(setShipping)(e.target.value)}>
              <option value="">Semua</option>
              <option value="COURIER">Kurir</option>
              <option value="PICKUP">Ambil di toko</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="sr-promo">Promo</FieldLabel>
            <Select id="sr-promo" value={promo} onChange={(e) => changeFilter(setPromo)(e.target.value)}>
              <option value="">Semua</option>
              <option value="PROMO">Dengan promo</option>
              <option value="NONE">Tanpa promo</option>
            </Select>
          </div>
          {isAdmin && (
            <div>
              <FieldLabel>Seller</FieldLabel>
              <SearchableSelect
                value={merchantId}
                onChange={(id) => {
                  setMerchantLabel(merchantOptions.find((o) => o.value === id)?.label ?? "");
                  changeFilter(setMerchantId)(id);
                }}
                options={merchantOptions}
                selectedLabel={merchantLabel}
                placeholder="Semua seller"
                searchPlaceholder="Cari nama toko, nama, atau email..."
                onQueryChange={setMerchantQuery}
                loading={merchantsLoading}
                aria-label="Filter seller"
              />
            </div>
          )}
          <div>
            <FieldLabel htmlFor="sr-search">Cari</FieldLabel>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
              <Input
                id="sr-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="No. pesanan, produk, customer"
                className="pl-9"
              />
            </div>
          </div>
        </div>
      </Card>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <SummaryCard icon={Wallet} label="Pendapatan" value={formatCurrency(summary.Revenue)} hint="Pesanan dibayar, tanpa ongkir" />
          <SummaryCard icon={Receipt} label="Penjualan Produk" value={formatCurrency(summary.GrossSales)} hint={`Sebelum diskon${summary.EditService ? `, termasuk jasa edit ${formatCurrency(summary.EditService)}` : ""}`} />
          <SummaryCard icon={Percent} label="Diskon Membership" value={formatCurrency(summary.MemberDiscount ?? 0)} hint="Untuk produk via prompt & siap print" />
          <SummaryCard icon={PackageCheck} label="Pesanan Dibayar" value={String(summary.PaidOrders)} hint={`dari ${summary.TotalOrders} pesanan`} />
          <SummaryCard
            icon={Boxes}
            label="Item Terjual"
            value={String(summary.ItemsSold)}
            hint={summary.WeightSoldGrams ? `Total berat ${formatGrams(summary.WeightSoldGrams)}` : undefined}
          />
          <SummaryCard icon={CircleCheck} label="Selesai" value={String(summary.CompletedOrders)} />
          <SummaryCard
            icon={TicketPercent}
            label="Pesanan Promo"
            value={String(summary.PromoOrders ?? 0)}
            hint={`Diskon ditanggung Petope ${formatCurrency(summary.PromoDiscount ?? 0)}`}
          />
          <SummaryCard
            icon={CircleX}
            label="Batal / Belum Bayar"
            value={`${summary.CancelledOrders} / ${summary.PendingOrders}`}
          />
          <SummaryCard
            icon={Star}
            label="Rating"
            value={summary.AvgRating != null ? `${summary.AvgRating.toLocaleString("id-ID")} / 5` : "-"}
            hint={summary.RatedOrders ? `dari ${summary.RatedOrders} ulasan` : "Belum ada ulasan"}
          />
        </div>
      )}

      <Card>
        {isLoading && rows.length === 0 ? (
          <div className="flex justify-center py-16">
            <Spinner className="size-6" />
          </div>
        ) : error ? (
          <EmptyState icon={BarChart3} title="Gagal memuat laporan" description={error instanceof Error ? error.message : undefined} />
        ) : rows.length === 0 ? (
          <EmptyState icon={BarChart3} title="Belum ada penjualan" description="Tidak ada pesanan pada periode dan filter ini." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                  <th className="whitespace-nowrap px-4 py-3">Pesanan</th>
                  {isAdmin && <th className="whitespace-nowrap px-4 py-3">Seller</th>}
                  <th className="whitespace-nowrap px-4 py-3">Customer</th>
                  <th className="whitespace-nowrap px-4 py-3">Kategori Produk</th>
                  <th className="whitespace-nowrap px-4 py-3">Item Code</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Qty</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Berat Total</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Harga</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Total</th>
                  <th className="whitespace-nowrap px-4 py-3">Pengiriman</th>
                  <th className="whitespace-nowrap px-4 py-3">Tgl Order</th>
                  <th className="whitespace-nowrap px-4 py-3">Tgl Bayar</th>
                  <th className="whitespace-nowrap px-4 py-3">Tgl Kirim</th>
                  <th className="whitespace-nowrap px-4 py-3">Tgl Terima</th>
                  <th className="min-w-44 px-4 py-3">Rating</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const status = r.Status ? STATUS_LABEL[r.Status.Name] : undefined;
                  const cancelled = r.Status?.Name === "CANCELLED";
                  return (
                    <tr key={r.Id} className="border-b border-border align-top last:border-0 hover:bg-surface-muted/40">
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link href={`/dashboard/orders/${r.Id}`} className="font-semibold text-ink hover:text-brand-purple">
                          {r.OrderNumber ?? r.Id.slice(0, 8)}
                        </Link>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone={status?.tone ?? "neutral"}>{status?.label ?? r.Status?.Name ?? "-"}</Badge>
                          {r.Promo && (
                            <span title={r.Promo.Title ?? undefined}>
                              <Badge tone="warning">
                                <TicketPercent className="size-3" /> Promo
                              </Badge>
                            </span>
                          )}
                        </div>
                        {r.Promo?.Title && <p className="mt-0.5 max-w-44 truncate text-[11px] text-ink-faint">{r.Promo.Title}</p>}
                      </td>
                      {isAdmin && <td className="whitespace-nowrap px-4 py-3 text-ink">{r.Seller.StoreName}</td>}
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="text-ink">{r.Customer?.Name ?? "-"}</p>
                        {r.Customer?.Phone && <p className="text-xs text-ink-soft">{r.Customer.Phone}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <ul className="space-y-1">
                          {r.Items.map((it) => (
                            <li key={it.Id} className="flex h-6 items-center gap-1.5">
                              <ItemCategoryBadge category={it.Category} />
                              {it.Material && <span className="text-xs text-ink-faint">{it.Material}</span>}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <ul className="space-y-1">
                          {r.Items.map((it) => (
                            <li key={it.Id} className="flex h-6 items-center" title={it.ItemCodeName ?? undefined}>
                              {it.ItemCode ? <span className="font-mono text-xs font-semibold text-ink">{it.ItemCode}</span> : <span className="text-ink-faint">-</span>}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <ul className="space-y-1">
                          {r.Items.map((it) => (
                            <li key={it.Id} className="flex h-6 items-center justify-end text-ink">
                              {it.Quantity}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <ul className="space-y-1">
                          {r.Items.map((it) => (
                            <li
                              key={it.Id}
                              className="flex h-6 items-center justify-end text-ink"
                              title={it.UnitWeightGrams !== null ? `${formatGrams(it.UnitWeightGrams)} × ${it.Quantity}` : undefined}
                            >
                              {formatGrams(it.WeightGrams)}
                            </li>
                          ))}
                        </ul>
                        {r.Items.length > 1 && r.TotalWeightGrams !== null && (
                          <p className="mt-1 border-t border-border pt-1 text-xs font-semibold text-ink">Total {formatGrams(r.TotalWeightGrams)}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <ul className="space-y-1">
                          {r.Items.map((it) => (
                            <li key={it.Id} className="flex h-6 items-center justify-end text-ink">
                              {formatCurrency(it.UnitPrice)}
                            </li>
                          ))}
                        </ul>
                        {(r.EditServiceAmount ?? 0) > 0 && (
                          <p className="mt-1 text-[11px] text-ink-faint">+ Jasa edit {formatCurrency(r.EditServiceAmount)}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <p className="font-semibold text-ink">{formatCurrency(r.TotalAmount + r.ShippingCost + (r.PackingFeeAmount ?? 0) - (r.Promo?.Amount ?? 0))}</p>
                        <p className="text-[11px] text-ink-faint">
                          Produk {formatCurrency(r.SubtotalAmount)}
                          {r.ShippingCost > 0 && ` · Ongkir ${formatCurrency(r.ShippingCost)}`}
                          {(r.PackingFeeAmount ?? 0) > 0 && ` · Packing ${formatCurrency(r.PackingFeeAmount)}`}
                        </p>
                        {r.DiscountAmount > 0 && (
                          <p className="text-[11px] font-semibold text-success">
                            {r.DiscountLabel ?? "Diskon Membership"} −{formatCurrency(r.DiscountAmount)}
                            {r.DiscountPartial && r.DiscountBase != null && (
                              <span className="block font-normal text-ink-faint">dari produk 3D {formatCurrency(r.DiscountBase)}</span>
                            )}
                          </p>
                        )}
                        {r.Promo && <p className="text-[11px] font-semibold text-brand-orange-deep">Promo Petope −{formatCurrency(r.Promo.Amount)}</p>}
                        {r.PaymentMethod && <p className="text-[11px] text-ink-faint">{r.PaymentMethod}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {r.Shipping?.Type === "PICKUP" ? (
                          <Badge tone="brand">Ambil di Toko</Badge>
                        ) : (
                          <span className="text-ink">{r.Shipping?.Courier ?? "-"}</span>
                        )}
                        {r.Shipping?.TrackingNumber && (
                          <p className="text-xs text-ink-soft">Resi {r.Shipping.TrackingNumber}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <DateCell value={r.Dates.OrderedAt} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <DateCell value={r.Dates.PaidAt} empty={cancelled ? "Batal" : "Belum bayar"} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <DateCell value={r.Dates.ShippedAt} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        {cancelled ? (
                          <span className="text-error">Batal {r.Dates.CancelledAt ? formatDateTime(r.Dates.CancelledAt) : ""}</span>
                        ) : (
                          <DateCell value={r.Dates.ReceivedAt} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <RatingCell rating={r.Rating} notes={r.RatingNotes} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <p className="text-xs text-ink-soft">
              Halaman {pagination.currentPage} dari {pagination.totalPages} · {pagination.totalItems} pesanan
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
