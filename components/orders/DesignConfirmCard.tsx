"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Scale } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { formatCurrency } from "@/lib/resources/format";
import { ITEM_CATEGORIES } from "@/lib/item-category";
import { useEditServiceFees } from "@/lib/use-edit-service-fees";
import { MasterPriceFields, quoteFromMaster, usePriceMaster } from "@/components/pricing/MasterPriceFields";
import { ColorTypeSelect } from "./ColorTypeSelect";
import { DesignSpecs, type DesignJobSpecs } from "./DesignSpecs";

export interface DesignLine {
  Id: string;
  Quantity: number | null;
  WeightGrams?: number | null;
  ProductId?: string | null;
  UnitPrice?: number | null;
  /** Jasa edit (once per line), as ordered; null when none or not set yet. */
  EditServiceFee?: number | string | null;
  AIModelId?: string | null;
  Notes?: string | null;
  ColorType?: string | null;
  Material?: { Name: string | null } | null;
  AIModel?: { ModelName: string | null; Job?: DesignJobSpecs | null } | null;
}

interface Line {
  material: string;
  weight: string;
  colorType: string;
}

const wantsEdit = (d: DesignLine) => Boolean(d.AIModel?.Job?.EditServiceRequested);

/**
 * "Konfirmasi Berat & Harga" — an AI-design order from the cart waits here
 * until the store checks each design's print weight (the app's figure is an
 * estimate from the customer's size). Price = Master Harga; the customer can
 * pay once confirmed.
 */
export function DesignConfirmCard({ orderId, items, onConfirmed }: { orderId: string; items: DesignLine[]; onConfirmed: () => void }) {
  const designs = items.filter((i) => !i.ProductId);
  const products = items.filter((i) => i.ProductId);
  const [values, setValues] = useState<Record<string, Line>>(() =>
    Object.fromEntries(
      designs.map((d) => [
        d.Id,
        {
          material: d.Material?.Name ?? "",
          weight: d.WeightGrams ? String(Math.round(Number(d.WeightGrams) * 100) / 100) : "",
          // The customer's wish (if any) as a starting point — the store decides.
          colorType: d.ColorType ?? d.AIModel?.Job?.ColorPreference ?? "",
        },
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const { data } = usePriceMaster();
  const master = data?.data;
  const fees = useEditServiceFees();

  const set = (id: string, patch: Partial<Line>) =>
    setValues((v) => ({ ...v, [id]: { ...v[id], ...patch } }));

  // The price at checkout, else the admin's (Aturan Jasa Edit) — applied by the server.
  const editFeeOf = (d: DesignLine) => (wantsEdit(d) ? Math.round(Number(d.EditServiceFee) || 0) || fees.prompt : 0);
  const feeMissing = fees.loaded && designs.some((d) => wantsEdit(d) && !editFeeOf(d));
  const designTotal = designs.reduce((sum, d) => {
    const q = quoteFromMaster(master, values[d.Id]?.material ?? "", Number(values[d.Id]?.weight));
    return q && sum !== null ? sum + q.unitPrice * Math.max(1, d.Quantity ?? 1) + editFeeOf(d) : null;
  }, 0 as number | null);
  const editTotal = designs.reduce((sum, d) => sum + editFeeOf(d), 0);
  const productTotal = products.reduce((sum, p) => sum + Number(p.UnitPrice ?? 0) * Math.max(1, p.Quantity ?? 1), 0);
  const ready = designs.every(
    (d) => values[d.Id]?.material && Number(values[d.Id]?.weight) > 0 && values[d.Id]?.colorType && (!wantsEdit(d) || editFeeOf(d) > 0),
  );

  const confirm = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`orders/${orderId}/confirm-design`, {
        method: "POST",
        json: {
          Items: designs.map((d) => ({
            Id: d.Id,
            WeightGrams: Number(values[d.Id].weight),
            MaterialName: values[d.Id].material,
            ColorType: values[d.Id].colorType,
          })),
        },
      });
      toast.success(res.message || "Berat & harga dikonfirmasi");
      onConfirmed();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal mengonfirmasi pesanan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-brand-orange/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scale className="size-4" /> Konfirmasi Berat & Harga
        </CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col gap-4">
        <p className="rounded-xl bg-brand-orange/10 px-3.5 py-2.5 text-xs text-brand-orange-deep">
          Customer menunggu konfirmasi Anda sebelum bisa membayar. Berat dari aplikasi hanya <b>perkiraan</b> dari ukuran
          desain — cek file 3D-nya, sesuaikan berat cetak dan bahan, tentukan jenis warna, lalu konfirmasi. Harga mengikuti
          Master Harga.
          {designs.some(wantsEdit) && <> Customer juga memakai <b>jasa edit</b> — tarifnya otomatis dari admin.</>}
        </p>
        {designs.map((d, i) => (
          <div key={d.Id} className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-sm font-bold text-ink">
              {ITEM_CATEGORIES.PROMPT}
              {designs.length > 1 && ` #${i + 1}`}
              <span className="font-normal text-ink-soft"> · {Math.max(1, d.Quantity ?? 1)} pcs</span>
            </p>
            <DesignSpecs job={d.AIModel?.Job} />
            {d.Notes && (
              <p className="whitespace-pre-line rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs text-ink-soft">
                <span className="font-semibold text-ink">Deskripsi customer:</span> {d.Notes}
              </p>
            )}
            <MasterPriceFields
              idPrefix={`confirm-${d.Id}`}
              material={values[d.Id]?.material ?? ""}
              onMaterial={(material) => set(d.Id, { material })}
              weight={values[d.Id]?.weight ?? ""}
              onWeight={(weight) => set(d.Id, { weight })}
              quantity={Math.max(1, d.Quantity ?? 1)}
            />
            <ColorTypeSelect
              id={`confirm-color-${d.Id}`}
              value={values[d.Id]?.colorType ?? ""}
              onChange={(colorType) => set(d.Id, { colorType })}
            />
            {wantsEdit(d) && (
              <div className="rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs">
                <p className="font-semibold text-ink">Jasa edit: {editFeeOf(d) ? formatCurrency(editFeeOf(d)) : fees.loaded ? "tarif belum diatur admin" : "…"}</p>
                <p className="mt-0.5 text-ink-faint">Tarif dari admin, dihitung sekali untuk desain ini (bukan per pcs) dan menjadi hak Anda.</p>
              </div>
            )}
          </div>
        ))}
        <dl className="space-y-1 text-sm">
          {editTotal > 0 && (
            <div className="flex justify-between">
              <dt className="text-ink-soft">Termasuk jasa edit</dt>
              <dd className="text-ink">{formatCurrency(editTotal)}</dd>
            </div>
          )}
          {products.length > 0 && (
            <div className="flex justify-between">
              <dt className="text-ink-soft">Produk lain di pesanan ini</dt>
              <dd className="text-ink">{formatCurrency(productTotal)}</dd>
            </div>
          )}
          <div className="flex justify-between font-bold">
            <dt className="text-ink">Total sebelum diskon & ongkir</dt>
            <dd className="text-ink">{designTotal === null ? "-" : formatCurrency(designTotal + productTotal)}</dd>
          </div>
        </dl>
        <p className="text-xs text-ink-soft">
          Diskon membership pelanggan dipotong otomatis dari harga desain (jasa edit dan produk jadi tidak ikut didiskon), PPN ditambahkan ke tagihan customer, dan ongkir dihitung ulang untuk berat
          baru. Fee transaksi dan admin fee dipotong dari hasil jualan Anda.
        </p>
        {feeMissing && (
          <p className="text-xs font-semibold text-error">
            Tarif jasa edit produk via prompt belum diatur admin. Hubungi admin Petope sebelum mengonfirmasi pesanan ini.
          </p>
        )}
        <Button onClick={confirm} loading={saving} disabled={!ready || designTotal === null}>
          Konfirmasi & Kirim Harga ke Customer
        </Button>
      </CardBody>
    </Card>
  );
}
