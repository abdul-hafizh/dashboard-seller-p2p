"use client";

import useSWR from "swr";
import { Calculator, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatCurrency } from "@/lib/resources/format";

/** Backend services/printFileAnalysis.service describe(): the automatic estimate of a print file. */
export interface PrintFileEstimateData {
  Status: "PENDING" | "DONE" | "FAILED" | "UNSUPPORTED" | "TOO_LARGE" | null;
  Error?: string | null;
  /** A preview PNG exists (3MF thumbnail or drawn from the mesh) at print-files/:id/preview. */
  HasPreview?: boolean;
  WidthMm?: number | null;
  DepthMm?: number | null;
  HeightMm?: number | null;
  VolumeCm3?: number | null;
  WeightGrams?: number | null;
  Engine?: string | null;
  Multicolor?: boolean;
  InfillPercentage?: number | null;
  Breakdown?: Record<"Model" | "Support" | "Flushed" | "Tower" | "Total", { grams?: number | null; meters?: number | null } | null> | null;
  Prices?: { Material: string; PricePerGram: number | null; UnitPrice: number | null; ItemCode: string | null; ItemCodeName: string | null }[];
  Selected?: { Material: string; UnitPrice: number | null; ItemCode: string | null } | null;
}

const dec = (v: number | null | undefined, digits = 2) =>
  v != null && Number.isFinite(Number(v)) ? Number(v).toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "?";
const mm = (v: number | null | undefined) => (v != null ? Number(v).toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "?");

const STATUS_TEXT: Record<string, string> = {
  UNSUPPORTED: "Estimasi otomatis hanya untuk file STL dan 3MF.",
  TOO_LARGE: "File lebih dari 1 GB — estimasi otomatis tidak dijalankan.",
  FAILED: "Estimasi otomatis gagal",
};

/**
 * The file's automatic estimate: real size (from the file), grams by the
 * Setting Slicer, and the price per material from the Master Harga. Reloads
 * itself while the analysis is still running. `quantity` multiplies the price.
 */
export function PrintFileEstimate({
  printFileId,
  initial,
  quantity = 1,
  materialName,
  onUse,
  compact = false,
}: {
  printFileId: string;
  initial?: PrintFileEstimateData | null;
  quantity?: number;
  materialName?: string | null;
  /** Shows "Pakai estimasi" — fills the order form with the grams (and material). */
  onUse?: (estimate: PrintFileEstimateData) => void;
  compact?: boolean;
}) {
  const { data } = useSWR(
    ["print-file-estimate", printFileId],
    () => apiFetch<{ Estimate?: PrintFileEstimateData }>(`print-files/${printFileId}`).then((r) => r.data?.Estimate ?? null),
    {
      fallbackData: initial ?? undefined,
      // Keep asking while the worker is busy (or nothing is known yet).
      refreshInterval: (latest) => (!latest || latest.Status === "PENDING" || latest.Status === null ? 4000 : 0),
      revalidateOnFocus: false,
    },
  );
  const e = data ?? null;

  if (!e || e.Status === "PENDING" || e.Status === null) {
    return (
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-ink-soft">
        <Loader2 className="size-3.5 animate-spin" /> Menghitung dimensi, berat & estimasi harga…
      </p>
    );
  }
  if (e.Status !== "DONE") {
    return (
      <>
        {e.HasPreview && <PrintFilePreviewImage printFileId={printFileId} compact={compact} />}
        <p className="mt-2 text-xs text-ink-faint">
        {STATUS_TEXT[e.Status] ?? "Estimasi tidak tersedia"}
        {e.Status === "FAILED" && e.Error ? `: ${e.Error}` : ""}. Isi berat manual setelah mengecek di slicer.
        </p>
      </>
    );
  }

  const qty = Math.max(1, quantity || 1);
  const selected = materialName ? e.Prices?.find((p) => p.Material.toUpperCase() === materialName.toUpperCase()) : null;
  const priced = (e.Prices ?? []).filter((p) => p.UnitPrice != null);

  return (
    <div className="mt-2 rounded-xl border border-border bg-surface-muted/60 p-2.5 text-xs">
      {e.HasPreview && <PrintFilePreviewImage printFileId={printFileId} compact={compact} />}
      <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
        <Calculator className="size-3.5 text-brand-purple" /> Estimasi otomatis dari file
      </p>
      <div className="mt-1 space-y-0.5 text-ink">
        <p>
          Dimensi <b>{mm(e.DepthMm)} × {mm(e.WidthMm)} × {mm(e.HeightMm)} mm</b> · volume {dec(e.VolumeCm3)} cm³
        </p>
        <p>
          Berat ± <b>{dec(e.WeightGrams)} g</b>
          {e.InfillPercentage != null && <span className="text-ink-soft"> (infill {e.InfillPercentage}%{e.Multicolor ? ", multicolor" : ""})</span>}
          {qty > 1 && <span className="text-ink-soft"> per pcs</span>}
        </p>
        {!compact && e.Breakdown && (
          <p className="text-ink-soft">
            Model {dec(e.Breakdown.Model?.grams)} g · support {dec(e.Breakdown.Support?.grams)} g
            {e.Multicolor && ` · flushed ${dec(e.Breakdown.Flushed?.grams)} g · tower ${dec(e.Breakdown.Tower?.grams)} g`}
          </p>
        )}
        {selected ? (
          <p>
            Harga {selected.Material}: <b>{selected.UnitPrice != null ? formatCurrency(selected.UnitPrice * qty) : "belum diatur di Master Harga"}</b>
            {qty > 1 && selected.UnitPrice != null && <span className="text-ink-soft"> ({qty} × {formatCurrency(selected.UnitPrice)})</span>}
            {selected.ItemCode && <span className="font-mono text-ink-soft"> · {selected.ItemCode}</span>}
          </p>
        ) : priced.length ? (
          <p>
            Harga:{" "}
            {priced.map((p, i) => (
              <span key={p.Material}>
                {i > 0 && " · "}
                {p.Material} <b>{formatCurrency((p.UnitPrice ?? 0) * qty)}</b>
              </span>
            ))}
          </p>
        ) : (
          <p className="text-ink-soft">Harga belum diatur di Master Harga untuk berat ini.</p>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-ink-faint">Perkiraan sistem sesuai Setting Slicer — cek di slicer sebelum membuat pesanan.</span>
        {onUse && (
          <button type="button" onClick={() => onUse(e)} className="text-[11px] font-semibold text-brand-purple hover:underline">
            Pakai estimasi
          </button>
        )}
      </div>
    </div>
  );
}

/** The file's preview image (3MF thumbnail or drawn by the backend) — click to open it full size. */
export function PrintFilePreviewImage({ printFileId, compact = false }: { printFileId: string; compact?: boolean }) {
  const src = `/api/backend/print-files/${printFileId}/preview`;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="mb-2 block w-fit" title="Lihat gambar pratinjau">
      {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the authenticated proxy */}
      <img
        src={src}
        alt="Pratinjau model 3D"
        className={`${compact ? "size-24" : "size-40"} rounded-lg border border-border bg-surface object-contain`}
      />
    </a>
  );
}
