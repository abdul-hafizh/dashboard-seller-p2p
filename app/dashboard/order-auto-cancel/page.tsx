"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { Ban, Play, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";
import { formatDateTime } from "@/lib/resources/format";

interface AutoCancelConfig {
  Enabled: boolean;
  EnabledAt: string | null;
  MaxDays: number;
  InstantMinutes: number;
  SameDayCutoff: string;
  SameDayDeadline: string;
  RegularCutoff: string;
  RegularDeadline: string;
  Holidays: string[];
}

interface AwaitingOrder {
  Id: string;
  OrderNumber: string | null;
  MerchantName: string | null;
  CustomerName: string | null;
  CourierCompany: string | null;
  CourierServiceName: string | null;
  ShipmentType: string | null;
  PaidAt: string;
  Rule: string | null;
  RuleLabel: string | null;
  DeadlineAt: string | null;
  Capped: boolean;
  Overdue: boolean;
  Covered: boolean;
}

interface AutoCancelData {
  config: AutoCancelConfig;
  ready: boolean;
  poLimits: { min: number; max: number };
  awaiting: AwaitingOrder[];
}

const ENDPOINT = "system/order-auto-cancel";

type Form = Omit<AutoCancelConfig, "EnabledAt" | "MaxDays" | "InstantMinutes" | "Holidays"> & {
  MaxDays: string;
  InstantMinutes: string;
  Holidays: string;
};

const toForm = (c: AutoCancelConfig): Form => ({
  Enabled: c.Enabled,
  MaxDays: String(c.MaxDays),
  InstantMinutes: String(c.InstantMinutes),
  SameDayCutoff: c.SameDayCutoff,
  SameDayDeadline: c.SameDayDeadline,
  RegularCutoff: c.RegularCutoff,
  RegularDeadline: c.RegularDeadline,
  Holidays: (c.Holidays || []).join("\n"),
});

/** Admin › Batal Otomatis: a paid order whose shipping the seller never arranged is cancelled, money back 100%. */
export default function OrderAutoCancelPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { data, isLoading, mutate } = useSWR(isAdmin ? ENDPOINT : null, () => apiFetch<AutoCancelData>(ENDPOINT));
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);

  // Load the saved values into the form whenever they come back from the API.
  const config = data?.data.config;
  const [synced, setSynced] = useState<typeof config>(undefined);
  if (config && config !== synced) {
    setSynced(config);
    setForm(toForm(config));
  }

  if (authLoading) return <FullPageSpinner />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya bisa diakses oleh Super Admin." />;
  }

  const awaiting = data?.data.awaiting ?? [];
  const ready = data?.data.ready ?? true;
  const po = data?.data.poLimits ?? { min: 3, max: 30 };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiFetch<AutoCancelData>(ENDPOINT, {
        method: "PUT",
        json: {
          ...form,
          MaxDays: Number(form.MaxDays),
          InstantMinutes: Number(form.InstantMinutes),
          Holidays: form.Holidays.split(/[\s,;]+/).filter(Boolean),
        },
      });
      toast.success("Pengaturan batal otomatis disimpan.");
      mutate(res, { revalidate: false });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    if (!confirm("Jalankan sekarang? Pesanan yang sudah lewat batas akan dibatalkan dan dicatat untuk refund 100%.")) return;
    setRunning(true);
    try {
      const res = await apiFetch<AutoCancelData>(`${ENDPOINT}/run`, { method: "POST" });
      toast.success(res.message || "Selesai.");
      mutate();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menjalankan.");
    } finally {
      setRunning(false);
    }
  };

  const overdue = awaiting.filter((o) => o.Overdue && o.Covered).length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Batal Otomatis</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Pesanan yang sudah dibayar dibatalkan otomatis bila seller belum klik <b>Atur Pengiriman (cetak resi)</b> sampai batas
          waktunya, dan dana dikembalikan <b>100%</b> ke customer (dicatat sebagai <i>Menunggu Payout DOKU</i> di{" "}
          <Link href="/dashboard/order-refunds" className="font-semibold text-brand-purple hover:underline">
            Pembatalan &amp; Refund
          </Link>
          ). Seller mendapat pengingat Telegram sebelum batas. Hanya pesanan yang dibayar <b>setelah fitur diaktifkan</b> yang
          dibatalkan. Hari kerja = Senin–Sabtu, kecuali tanggal libur di bawah. Sistem memeriksa setiap 5 menit. Masa Pre-Order
          ({po.min}–{po.max} hari kerja) diatur per kategori di{" "}
          <Link href="/dashboard/product-categories" className="font-semibold text-brand-purple hover:underline">
            Kategori Produk
          </Link>
          .
        </p>
      </div>

      {!ready && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Kolom database belum ada. Jalankan <code>node scripts/add-order-auto-cancel.js</code> di server backend lalu restart.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ban className="size-4" /> Aturan
          </CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-5">
          {isLoading || !form ? (
            <div className="flex justify-center py-6">
              <Spinner className="size-6" />
            </div>
          ) : (
            <>
              <label className="flex max-w-md items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                <Checkbox checked={form.Enabled} onChange={(e) => set("Enabled", e.target.checked)} />
                <span className="text-sm font-medium text-ink">Aktifkan batal otomatis</span>
              </label>
              {config?.EnabledAt && (
                <p className="-mt-3 text-xs text-ink-soft">Berlaku untuk pesanan yang dibayar sejak {formatDateTime(config.EnabledAt)}.</p>
              )}

              <div className="grid gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <FieldLabel required>Batas maksimal (hari)</FieldLabel>
                  <p className="text-xs text-ink-soft">
                    Default Petope 7 hari sejak dibayar. Berlaku untuk semua aturan termasuk Pre-Order, juga untuk ambil di
                    toko. 1–30 hari.
                  </p>
                  <Input type="number" min={1} max={30} value={form.MaxDays} onChange={(e) => set("MaxDays", e.target.value)} className="max-w-xs" />
                </div>
                <div className="flex flex-col gap-2">
                  <FieldLabel required>Instan (menit)</FieldLabel>
                  <p className="text-xs text-ink-soft">
                    Sejak pesanan dibayar, atau sejak toko buka bila dibayar di luar jam operasional. 15–720 menit.
                  </p>
                  <Input
                    type="number"
                    min={15}
                    max={720}
                    value={form.InstantMinutes}
                    onChange={(e) => set("InstantMinutes", e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <FieldLabel required>Same Day</FieldLabel>
                  <p className="text-xs text-ink-soft">Dibayar sebelum jam batas → hari itu juga; setelahnya → hari kerja berikutnya.</p>
                  <div className="flex items-center gap-2 text-sm text-ink">
                    sebelum
                    <Input type="time" value={form.SameDayCutoff} onChange={(e) => set("SameDayCutoff", e.target.value)} className="w-32" />
                    batal pukul
                    <Input type="time" value={form.SameDayDeadline} onChange={(e) => set("SameDayDeadline", e.target.value)} className="w-32" />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <FieldLabel required>Reguler, Next Day, Hemat &amp; Kargo</FieldLabel>
                  <p className="text-xs text-ink-soft">Dibayar sebelum jam batas → hari itu juga; setelahnya → hari kerja berikutnya.</p>
                  <div className="flex items-center gap-2 text-sm text-ink">
                    sebelum
                    <Input type="time" value={form.RegularCutoff} onChange={(e) => set("RegularCutoff", e.target.value)} className="w-32" />
                    batal pukul
                    <Input type="time" value={form.RegularDeadline} onChange={(e) => set("RegularDeadline", e.target.value)} className="w-32" />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <FieldLabel>Tanggal libur</FieldLabel>
                <p className="text-xs text-ink-soft">Satu tanggal per baris, format TAHUN-BULAN-TANGGAL (contoh 2026-12-25). Tidak dihitung hari kerja.</p>
                <textarea
                  rows={4}
                  value={form.Holidays}
                  onChange={(e) => set("Holidays", e.target.value)}
                  placeholder={"2026-12-25\n2027-01-01"}
                  className="max-w-sm rounded-xl border border-border bg-surface px-3.5 py-2.5 font-mono text-sm text-ink outline-none focus:border-brand-purple"
                />
              </div>

              <div>
                <Button loading={saving} onClick={save}>
                  Simpan Pengaturan
                </Button>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-ink">Belum Atur Pengiriman</h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              {awaiting.length} pesanan sudah dibayar tapi resinya belum dicetak
              {config?.Enabled && overdue > 0 ? ` · ${overdue} sudah lewat batas` : ""}.
            </p>
          </div>
          {config?.Enabled && awaiting.length > 0 && (
            <Button variant="outline" size="sm" loading={running} onClick={runNow}>
              <Play className="size-4" /> Jalankan Sekarang
            </Button>
          )}
        </div>
        {awaiting.length === 0 ? (
          <EmptyState icon={Ban} title="Tidak ada pesanan menunggu" description="Semua pesanan yang dibayar sudah diatur pengirimannya." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                  <th className="whitespace-nowrap px-4 py-3">Pesanan</th>
                  <th className="whitespace-nowrap px-4 py-3">Customer</th>
                  <th className="whitespace-nowrap px-4 py-3">Seller</th>
                  <th className="whitespace-nowrap px-4 py-3">Aturan</th>
                  <th className="whitespace-nowrap px-4 py-3">Dibayar</th>
                  <th className="whitespace-nowrap px-4 py-3">Batal Otomatis</th>
                </tr>
              </thead>
              <tbody>
                {awaiting.map((o) => (
                  <tr key={o.Id} className="border-b border-border last:border-0 hover:bg-surface-muted/40">
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link href={`/dashboard/orders/${o.Id}`} className="font-semibold text-brand-purple hover:underline">
                        #{o.OrderNumber || o.Id.slice(0, 8)}
                      </Link>
                      <p className="text-xs text-ink-faint">
                        {o.ShipmentType === "PICKUP"
                          ? "Ambil di toko"
                          : [o.CourierCompany?.toUpperCase(), o.CourierServiceName].filter(Boolean).join(" ") || "Kurir"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink">{o.CustomerName || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink">{o.MerchantName || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-ink">
                      {o.RuleLabel || "-"}
                      {o.Capped && <span className="text-ink-faint"> · dibatasi maks.</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-ink">{formatDateTime(o.PaidAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      {!config?.Enabled ? (
                        <Badge tone="neutral">Nonaktif</Badge>
                      ) : !o.Covered ? (
                        <Badge tone="neutral">Dibayar sebelum aktif</Badge>
                      ) : !o.DeadlineAt ? (
                        "-"
                      ) : o.Overdue ? (
                        <Badge tone="error">Lewat batas · {formatDateTime(o.DeadlineAt)}</Badge>
                      ) : (
                        <span className="text-ink">{formatDateTime(o.DeadlineAt)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
