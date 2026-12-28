"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Lock, Truck } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Spinner } from "@/components/ui/Spinner";

interface ShippingCouriersResponse {
  MerchantId: string;
  /** null = every courier (never set). */
  Selected: string[] | null;
  /** Courier companies from Master Metode Pengiriman (cargo and store pickup left out). */
  Options: { Provider: string; Names: string[] }[];
  /** Cargo couriers — always offered. */
  Cargo: string[];
  /** false until the backend migration has run. */
  Ready: boolean;
}

const key = (s: string) => s.toLowerCase();

/**
 * "Jasa Kirim yang Dilayani" — the courier companies customers can pick at
 * checkout for this store. Cargo couriers are always on (oversize packages
 * can only go by cargo); store pickup is separate and unaffected.
 *
 * Without `merchantId` it edits the logged-in merchant's own setting; with
 * it (super admin, merchant detail page) it edits that merchant's.
 */
export function ShippingCouriersCard({ merchantId }: { merchantId?: string }) {
  const path = merchantId ? `merchants/${merchantId}/shipping-couriers` : "merchants/me/shipping-couriers";
  const readPath = merchantId ? `${path}/manage` : path;
  const { data, isLoading, mutate } = useSWR(readPath, () => apiFetch<ShippingCouriersResponse>(readPath));
  const current = data?.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Truck className="size-4" /> Jasa Kirim yang Dilayani
        </CardTitle>
      </CardHeader>
      <CardBody>
        {isLoading || !current ? (
          <div className="flex justify-center py-6">
            <Spinner className="size-5" />
          </div>
        ) : !current.Ready ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            Fitur ini belum aktif di server (kolom database belum dibuat). Sementara semua jasa kirim ditawarkan ke customer.
          </p>
        ) : (
          <ShippingCouriersEditor
            key={JSON.stringify(current.Selected)}
            current={current}
            onSave={async (couriers) => {
              const res = await apiFetch<ShippingCouriersResponse>(path, { method: "PUT", json: { Couriers: couriers } });
              await mutate(res, { revalidate: false });
            }}
          />
        )}
      </CardBody>
    </Card>
  );
}

function ShippingCouriersEditor({
  current,
  onSave,
}: {
  current: ShippingCouriersResponse;
  onSave: (couriers: string[]) => Promise<void>;
}) {
  const all = current.Options.map((o) => o.Provider);
  // Never set = every courier ticked.
  const initial = current.Selected === null ? all : all.filter((p) => current.Selected!.some((s) => key(s) === key(p)));
  const [selected, setSelected] = useState<string[]>(initial);
  const [saving, setSaving] = useState(false);
  const dirty = current.Selected === null || selected.slice().sort().join() !== initial.slice().sort().join();

  const toggle = (provider: string, on: boolean) =>
    setSelected((s) => (on ? [...s, provider] : s.filter((p) => p !== provider)));

  const save = async () => {
    if (selected.length === 0) {
      toast.error("Pilih minimal satu jasa kirim.");
      return;
    }
    setSaving(true);
    try {
      await onSave(all.filter((p) => selected.includes(p)));
      toast.success("Jasa kirim disimpan");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan jasa kirim.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">
        Centang jasa kirim yang bisa dilayani tokomu. Saat customer checkout di tokomu, hanya jasa kirim yang dicentang
        (ditambah kurir kargo) yang muncul. Ambil di Toko tetap tersedia.
        {current.Selected === null && <> Saat ini <b>semua jasa kirim</b> ditawarkan.</>}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {current.Options.map((o) => (
          <label
            key={o.Provider}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 hover:bg-surface-muted"
          >
            <Checkbox className="mt-0.5" checked={selected.includes(o.Provider)} onChange={(e) => toggle(o.Provider, e.target.checked)} />
            <span>
              <span className="block text-sm font-semibold text-ink">{o.Provider}</span>
              <span className="block text-xs text-ink-faint">{o.Names.join(", ")}</span>
            </span>
          </label>
        ))}
      </div>
      {current.Cargo.length > 0 && (
        <div className="rounded-xl border border-border bg-surface-muted/50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Lock className="size-3.5" /> Kurir kargo — selalu aktif
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">{current.Cargo.join(", ")}</p>
          <p className="mt-1 text-xs text-ink-faint">
            Wajib untuk pesanan yang terlalu besar, panjang, atau banyak — paket seperti itu hanya bisa dikirim kurir kargo.
          </p>
        </div>
      )}
      <div className="flex justify-end">
        <Button onClick={save} loading={saving} disabled={!dirty || saving}>
          Simpan Jasa Kirim
        </Button>
      </div>
    </div>
  );
}
