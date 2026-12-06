"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, ShoppingCart, ChevronRight as ArrowRight, Star, MessageSquareText, SlidersHorizontal, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { TierBadge } from "@/components/customers/TierBadge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { formatCurrency, formatDate } from "@/lib/resources/format";
import { ALL_TIME, PeriodFilter, periodQuery, type Period } from "@/components/ui/PeriodFilter";
import { ItemCategoryBadge, orderCategories } from "@/components/orders/ItemCategoryBadge";
import { ITEM_CATEGORIES } from "@/lib/item-category";
import { formatGrams, orderGrams } from "@/lib/order-weight";
import { ExportButton } from "@/components/ui/ExportButton";
import { Select } from "@/components/ui/Select";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { storeName, type MerchantRow } from "@/components/merchants/merchant-ui";

interface OrderRow {
  Id: string;
  OrderNumber: string | null;
  CustomerId: string | null;
  TotalAmount: number | null;
  CreatedAt: string | null;
  Rating: number | null;
  RatingNotes: string | null;
  Status: { Id: number; Name: string; ColorCode: string | null } | null;
  AwaitingMerchantConfirmation?: boolean | null;
  Customer?: { UserId?: string | null; User?: { FullName: string | null; Phone: string | null; UserLevel?: string | null } | null } | null;
  Items?: {
    ProductId?: string | null;
    AIModelId?: string | null;
    Quantity?: number | null;
    /** One unit, grams. */
    WeightGrams?: number | null;
    Product?: { ProductName: string | null; Weight?: number | null } | null;
    AIModel?: { Weight?: number | null; Job?: { UserId?: string | null } | null } | null;
  }[] | null;
  Merchant?: {
    FullName: string | null;
    Company?: { Name: string | null } | null;
    Branch?: { Name: string | null } | null;
  } | null;
  Shipments?: { ShipmentType: string | null; CourierCompany: string | null; CourierServiceName: string | null }[] | null;
}

/** Backend GET /orders filters (besides search + period). */
interface Filters {
  /** "" | "awaiting" | "tab:<tab>" | "status:<StatusId>" */
  status: string;
  category: string;
  shipping: string;
  courier: string;
  rating: string;
  sort: string;
  merchantId: string;
}

const NO_FILTERS: Filters = { status: "", category: "", shipping: "", courier: "", rating: "", sort: "", merchantId: "" };

/** The app's order stages (backend ?tab=). */
const STAGES = [
  { value: "unpaid", label: "Belum dibayar" },
  { value: "packing", label: "Dikemas" },
  { value: "shipped", label: "Dikirim" },
  { value: "completed", label: "Selesai" },
  { value: "review", label: "Selesai, belum diulas" },
  { value: "returns", label: "Pengembalian" },
  { value: "cancelled", label: "Dibatalkan" },
];

function filterQuery(f: Filters) {
  const [kind, value] = f.status.split(":");
  return {
    tab: kind === "tab" ? value : undefined,
    statusId: kind === "status" ? value : undefined,
    awaitingConfirmation: f.status === "awaiting" ? "1" : undefined,
    category: f.category || undefined,
    shipping: f.shipping || undefined,
    courier: f.courier || undefined,
    rating: f.rating || undefined,
    sort: f.sort || undefined,
    merchantId: f.merchantId || undefined,
  };
}

const sellerLabel = (s: MerchantRow) => storeName(s) || s.FullName || s.Email || s.Id;

/** Store/branch name takes precedence over the logged-in staff account's own name. */
function merchantLabel(merchant: OrderRow["Merchant"]): string {
  return merchant?.Branch?.Name || merchant?.Company?.Name || merchant?.FullName || "-";
}

export default function OrdersPage() {
  const { isAdmin } = useAuth();
  const [page, setPage] = useState(1);
  const [period, setPeriod] = useState<Period>(ALL_TIME);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sellerLabelPicked, setSellerLabelPicked] = useState("");
  const [sellerQuery, setSellerQuery] = useState("");

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const activeFilters = (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((k) => k !== "sort" && filters[k]).length;
  const resetFilters = () => {
    setFilters(NO_FILTERS);
    setSellerLabelPicked("");
    setPage(1);
  };

  const { data: statusesData } = useSWR(["order-statuses", "all"], () =>
    apiFetch<{ Id: number; Name: string }[]>("order-statuses", { query: { limit: 200 } }),
  );
  const { data: optionsData } = useSWR("orders/filter-options", () => apiFetch<{ Couriers: string[] }>("orders/filter-options"));
  const { data: sellers, isLoading: sellersLoading } = useSWR(
    isAdmin ? ["order-seller-options", sellerQuery] : null,
    () => apiFetch<MerchantRow[]>("admin/merchants", { query: { limit: 100, search: sellerQuery || undefined } }),
    { keepPreviousData: true },
  );
  const sellerOptions = [...(sellers?.data ?? [])]
    .map((s) => ({ value: s.Id, label: sellerLabel(s), hint: [s.FullName !== sellerLabel(s) && s.FullName, s.Email].filter(Boolean).join(" · ") }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const couriers = optionsData?.data?.Couriers ?? [];

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const query = { search: search || undefined, ...periodQuery(period), ...filterQuery(filters) };
  const { data, isLoading } = useSWR(["orders", page, JSON.stringify(query)], () =>
    apiFetch<OrderRow[]>("orders", { query: { page, limit: 10, ...query } }),
  );

  const rows = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-extrabold text-ink">Pesanan</h1>
          <p className="mt-0.5 text-xs text-ink-soft">Pantau status pesanan yang masuk.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodFilter label="Tanggal pesanan" value={period} onChange={(p) => { setPeriod(p); setPage(1); }} />
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari no. pesanan, nama, atau HP..."
              className="w-full pl-9 sm:w-64"
            />
          </div>
          <ExportButton path="orders/export" query={query} />
        </div>
      </div>

      <div className="flex flex-col gap-3 border-b border-border bg-surface-muted/30 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-soft">
            <SlidersHorizontal className="size-3.5" /> Filter
            {activeFilters > 0 && <Badge tone="brand">{activeFilters} aktif</Badge>}
          </p>
          {(activeFilters > 0 || filters.sort) && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <X className="size-4" /> Reset filter
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <Select aria-label="Filter status" value={filters.status} onChange={(e) => setFilter("status", e.target.value)}>
            <option value="">Semua status</option>
            <option value="awaiting">Perlu konfirmasi berat</option>
            <optgroup label="Tahap pesanan">
              {STAGES.map((s) => (
                <option key={s.value} value={`tab:${s.value}`}>{s.label}</option>
              ))}
            </optgroup>
            {(statusesData?.data?.length ?? 0) > 0 && (
              <optgroup label="Status sistem">
                {statusesData!.data!.map((s) => (
                  <option key={s.Id} value={`status:${s.Id}`}>{s.Name}</option>
                ))}
              </optgroup>
            )}
          </Select>
          <Select aria-label="Filter kategori" value={filters.category} onChange={(e) => setFilter("category", e.target.value)}>
            <option value="">Semua kategori</option>
            <option value="READY">{ITEM_CATEGORIES.READY}</option>
            <option value="PROMPT">{ITEM_CATEGORIES.PROMPT}</option>
            <option value="PRINT_FILE">{ITEM_CATEGORIES.PRINT_FILE}</option>
          </Select>
          <Select
            aria-label="Filter pengiriman"
            value={filters.shipping}
            onChange={(e) => {
              const v = e.target.value;
              setFilters((f) => ({ ...f, shipping: v, courier: v === "PICKUP" ? "" : f.courier }));
              setPage(1);
            }}
          >
            <option value="">Semua pengiriman</option>
            <option value="DELIVERY">Dikirim kurir</option>
            <option value="PICKUP">Ambil di Toko</option>
          </Select>
          <Select
            aria-label="Filter kurir"
            value={filters.courier}
            disabled={filters.shipping === "PICKUP"}
            onChange={(e) => setFilter("courier", e.target.value)}
          >
            <option value="">Semua kurir</option>
            {couriers.map((c) => (
              <option key={c} value={c}>{c.toUpperCase()}</option>
            ))}
          </Select>
          <Select aria-label="Filter rating" value={filters.rating} onChange={(e) => setFilter("rating", e.target.value)}>
            <option value="">Semua rating</option>
            <option value="rated">Sudah diulas</option>
            <option value="unrated">Belum diulas</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={String(n)}>{"★".repeat(n)} ({n})</option>
            ))}
          </Select>
          <Select aria-label="Urutkan" value={filters.sort} onChange={(e) => setFilter("sort", e.target.value)}>
            <option value="">Terbaru</option>
            <option value="oldest">Terlama</option>
            <option value="total_desc">Total tertinggi</option>
            <option value="total_asc">Total terendah</option>
          </Select>
          {isAdmin && (
            <SearchableSelect
              value={filters.merchantId}
              onChange={(id) => {
                setFilter("merchantId", id);
                setSellerLabelPicked(sellerOptions.find((o) => o.value === id)?.label ?? "");
              }}
              options={sellerOptions}
              selectedLabel={sellerLabelPicked}
              placeholder="Semua seller"
              searchPlaceholder="Cari nama toko, nama, atau email..."
              onQueryChange={setSellerQuery}
              loading={sellersLoading}
              className="w-full"
              aria-label="Filter seller"
            />
          )}
        </div>
      </div>

      {isLoading && rows.length === 0 ? (
        <div className="flex justify-center py-16">
          <Spinner className="size-6" />
        </div>
      ) : rows.length === 0 ? (
        activeFilters > 0 || search ? (
          <EmptyState icon={ShoppingCart} title="Tidak ada pesanan yang cocok" description="Coba ubah atau reset filter." />
        ) : (
          <EmptyState icon={ShoppingCart} title="Belum ada pesanan" description="Pesanan dari pelanggan akan muncul di sini." />
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                <th className="whitespace-nowrap px-4 py-3">No. Pesanan</th>
                <th className="whitespace-nowrap px-4 py-3">Pelanggan</th>
                {isAdmin && <th className="whitespace-nowrap px-4 py-3">Seller</th>}
                <th className="whitespace-nowrap px-4 py-3">Kategori</th>
                <th className="whitespace-nowrap px-4 py-3">Berat</th>
                <th className="whitespace-nowrap px-4 py-3">Status</th>
                <th className="whitespace-nowrap px-4 py-3">Kurir</th>
                <th className="whitespace-nowrap px-4 py-3">Total</th>
                <th className="whitespace-nowrap px-4 py-3">Rating</th>
                <th className="whitespace-nowrap px-4 py-3">Tanggal</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.Id} className="border-b border-border last:border-0 hover:bg-surface-muted/40">
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">
                    {order.OrderNumber ?? order.Id.slice(0, 8)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink">
                    <div className="flex items-center gap-2">
                      <span>{order.Customer?.User?.FullName ?? "-"}</span>
                      {order.Customer?.User?.UserLevel && (
                        <TierBadge code={order.Customer.User.UserLevel} />
                      )}
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{merchantLabel(order.Merchant)}</td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {orderCategories(order.Items, order.Customer?.UserId).map((c) => (
                        <ItemCategoryBadge key={c} category={c} />
                      ))}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatGrams(orderGrams(order.Items))}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {order.AwaitingMerchantConfirmation ? (
                      <Badge tone="warning">Perlu konfirmasi berat</Badge>
                    ) : (
                      <Badge tone="info">{order.Status?.Name ?? "-"}</Badge>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">
                    {order.Shipments?.[0]?.ShipmentType === "PICKUP" ? (
                      <Badge tone="brand">Ambil di Toko</Badge>
                    ) : order.Shipments?.[0]?.CourierCompany ? (
                      `${order.Shipments[0].CourierCompany}${order.Shipments[0].CourierServiceName ? ` · ${order.Shipments[0].CourierServiceName}` : ""}`
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink">{formatCurrency(order.TotalAmount)}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {order.Rating != null ? (
                      <div className="flex items-center gap-1.5 text-ink">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" />
                        <span className="font-semibold">{order.Rating}/5</span>
                        {order.RatingNotes && (
                          <MessageSquareText
                            className="size-3.5 text-ink-faint"
                            aria-label="Ada komentar pelanggan"
                          >
                            <title>{order.RatingNotes}</title>
                          </MessageSquareText>
                        )}
                      </div>
                    ) : (
                      <span className="text-ink-faint">-</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{formatDate(order.CreatedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/dashboard/orders/${order.Id}`}>
                      <Button variant="ghost" size="sm">
                        Lihat <ArrowRight className="size-4" />
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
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
  );
}
