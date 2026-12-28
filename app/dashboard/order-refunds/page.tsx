"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Ban, Search, Settings2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatCurrency, formatDateTime } from "@/lib/resources/format";
import { ALL_TIME, PeriodFilter, periodQuery, type Period } from "@/components/ui/PeriodFilter";
import { ExportButton } from "@/components/ui/ExportButton";

// Riwayat Pembatalan & Refund: paid orders that were cancelled — batal
// otomatis (the store never arranged shipping in time), by the store, or by
// an admin — and the 100% refund each customer is owed. DOKU payout isn't
// available yet, so every refund stays "Menunggu Payout DOKU" for now.
// See api-meshy OrderRefundController / paidOrderCancel.service.

interface OrderRefund {
  Id: string;
  OrderId: string;
  OrderNumber: string | null;
  Amount: number;
  Source: "AUTO" | "SELLER" | "ADMIN";
  SourceLabel: string;
  Reason: string | null;
  Status: "WAITING_PAYOUT" | "REFUNDED";
  StatusLabel: string;
  CreatedAt: string;
  RefundedAt: string | null;
  CustomerName: string | null;
  StoreName: string | null;
  CancelledBy: string | null;
}

const SOURCES = [
  { key: "", label: "Semua" },
  { key: "AUTO", label: "Batal Otomatis" },
  { key: "SELLER", label: "Dibatalkan Toko" },
  { key: "ADMIN", label: "Dibatalkan Admin" },
] as const;

const SOURCE_TONE = { AUTO: "warning", SELLER: "info", ADMIN: "neutral" } as const;

export default function OrderRefundsPage() {
  const { isAdmin, isMerchant } = useAuth();
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<Period>(ALL_TIME);
  const query = { source: source || undefined, search: search.trim() || undefined, ...periodQuery(period) };

  const list = useSWR(isAdmin || isMerchant ? ["order-refunds", source, search, period.from, period.to] : null, () =>
    apiFetch<OrderRefund[]>("order-refunds", { query }),
  );

  if (!isAdmin && !isMerchant) {
    return <EmptyState icon={Ban} title="Tidak ada akses" description="Menu ini untuk seller dan admin." />;
  }

  const rows = list.data?.data ?? [];
  const total = rows.reduce((s, r) => s + Number(r.Amount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Pembatalan &amp; Refund</h1>
          <p className="text-sm text-ink-soft">
            Pesanan yang dibatalkan setelah dibayar — batal otomatis karena pengiriman belum diatur sampai batas waktu, dibatalkan
            toko, atau dibatalkan admin. Dana dikembalikan <b>100%</b> ke customer lewat payout DOKU (saat ini masih{" "}
            <i>Menunggu Payout DOKU</i>).
          </p>
        </div>
        {isAdmin && (
          <Link href="/dashboard/order-auto-cancel">
            <Button size="sm" variant="outline" type="button">
              <Settings2 className="size-4" /> Pengaturan Batal Otomatis
            </Button>
          </Link>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Riwayat</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
              <Input className="pl-9" placeholder="Cari no. pesanan" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <PeriodFilter value={period} onChange={setPeriod} label="Tanggal batal" />
            <ExportButton path="order-refunds/export" query={query} />
          </div>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SOURCES.map((f) => (
              <Button key={f.key} size="sm" type="button" variant={source === f.key ? "primary" : "outline"} onClick={() => setSource(f.key)}>
                {f.label}
              </Button>
            ))}
          </div>

          {list.isLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Ban} title="Belum ada pembatalan" description="Pesanan berbayar yang dibatalkan akan muncul di sini." />
          ) : (
            <>
              <p className="text-xs text-ink-soft">
                {rows.length} pembatalan · total refund <b className="text-ink">{formatCurrency(total)}</b>
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                      <th className="whitespace-nowrap px-4 py-3">Tanggal</th>
                      <th className="whitespace-nowrap px-4 py-3">Pesanan</th>
                      {isAdmin && <th className="whitespace-nowrap px-4 py-3">Toko</th>}
                      <th className="whitespace-nowrap px-4 py-3">Customer</th>
                      <th className="whitespace-nowrap px-4 py-3">Jenis</th>
                      <th className="px-4 py-3">Alasan</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">Refund</th>
                      <th className="whitespace-nowrap px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.Id} className="border-b border-border align-top last:border-0 hover:bg-surface-muted/40">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink">{formatDateTime(r.CreatedAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link href={`/dashboard/orders/${r.OrderId}`} className="font-semibold text-brand-purple hover:underline">
                            #{r.OrderNumber || r.OrderId.slice(0, 8)}
                          </Link>
                        </td>
                        {isAdmin && <td className="whitespace-nowrap px-4 py-3 text-ink">{r.StoreName || "-"}</td>}
                        <td className="whitespace-nowrap px-4 py-3 text-ink">{r.CustomerName || "-"}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge tone={SOURCE_TONE[r.Source] ?? "neutral"}>{r.SourceLabel}</Badge>
                          {r.CancelledBy && <p className="mt-1 text-[11px] text-ink-faint">oleh {r.CancelledBy}</p>}
                        </td>
                        <td className="min-w-56 px-4 py-3 text-xs text-ink-soft">{r.Reason || "-"}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-ink">{formatCurrency(r.Amount)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge tone={r.Status === "REFUNDED" ? "success" : "warning"}>{r.StatusLabel}</Badge>
                          {r.RefundedAt && <p className="mt-1 text-[11px] text-ink-faint">{formatDateTime(r.RefundedAt)}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
