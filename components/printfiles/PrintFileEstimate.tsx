"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import useSWR, { useSWRConfig } from "swr";
import { toast } from "sonner";
import { Box, Calculator, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency } from "@/lib/resources/format";

// three.js only loads when someone opens the 3D view.
const PrintFile3DViewer = dynamic(() => import("./PrintFile3DViewer").then((m) => m.PrintFile3DViewer), { ssr: false });

/** Backend services/printFileAnalysis.service describe(): the automatic estimate of a print file. */
export interface PrintFileEstimateData {
  Status: "PENDING" | "DONE" | "FAILED" | "UNSUPPORTED" | "TOO_LARGE" | null;
  Error?: string | null;
  /** A preview PNG exists (3MF thumbnail or drawn from the mesh) at print-files/:id/preview. */
  HasPreview?: boolean;
  /** The light mesh for the 3D viewer (print-files/:id/model); Reduced = simplified from SourceTriangles. */
  Model3D?: { Triangles: number; SourceTriangles: number; Reduced: boolean } | null;
  Settings?: { support_enabled?: boolean; client_standard_preset?: string | null } | null;
  /** The Setting Slicer profile the weight is computed with (null = analysed before profiles existed). */
  Profile?: { Id: string; Name: string } | null;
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
      {(e.HasPreview || e.Model3D) && (
        <div className="mb-2 flex flex-wrap items-end gap-2">
          {e.HasPreview && <PrintFilePreviewImage printFileId={printFileId} compact={compact} className="" />}
          {e.Model3D && <PrintFile3DButton printFileId={printFileId} estimate={e} />}
        </div>
      )}
      <p className="inline-flex items-center gap-1.5 font-semibold text-ink">
        <Calculator className="size-3.5 text-brand-purple" /> Estimasi otomatis dari file
      </p>
      <div className="mt-1 space-y-0.5 text-ink">
        <p>
          Dimensi <b>{mm(e.DepthMm)} × {mm(e.WidthMm)} × {mm(e.HeightMm)} mm</b> · volume {dec(e.VolumeCm3)} cm³
        </p>
        <SlicerProfilePicker printFileId={printFileId} estimate={e} />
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
        <span className="text-[11px] text-ink-faint">Perkiraan sistem sesuai profil slicer di atas — cek di slicer sebelum membuat pesanan.</span>
        {onUse && (
          <button type="button" onClick={() => onUse(e)} className="text-[11px] font-semibold text-brand-purple hover:underline">
            Pakai estimasi
          </button>
        )}
      </div>
    </div>
  );
}

/** Backend GET slicer-settings/profiles (master profil, set by the admin). */
interface SlicerProfileOption {
  Id: string;
  Name: string;
  IsDefault: boolean;
  DefaultInfillPercent: number;
  SupportEnabled: boolean;
  /** null = the admin's profile (every store); else the seller who owns it. */
  OwnerId?: string | null;
  OwnerName?: string;
}

const sameId = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Which Setting Slicer profile the weight is computed with — the store or the
 * admin can pick another; the weight and prices are recomputed (dimensions
 * come from the file and never change). An order already made keeps its price.
 */
function SlicerProfilePicker({ printFileId, estimate: e }: { printFileId: string; estimate: PrintFileEstimateData }) {
  const { mutate } = useSWRConfig();
  const { data } = useSWR("slicer-settings/profiles", () => apiFetch<SlicerProfileOption[]>("slicer-settings/profiles"), { revalidateOnFocus: false });
  const { isAdmin } = useAuth();
  // The admin sees every store's profiles; a file only takes the admin's ones
  // or its own store's (a seller's list already comes filtered).
  const { data: merchantId } = useSWR(isAdmin ? ["print-file-merchant", printFileId] : null, () =>
    apiFetch<{ MerchantId?: string }>(`print-files/${printFileId}`).then((r) => r.data?.MerchantId ?? null),
  { revalidateOnFocus: false });
  const [saving, setSaving] = useState(false);
  const profiles = (data?.data ?? []).filter((p) => !isAdmin || !p.OwnerId || sameId(p.OwnerId, merchantId));
  const current = e.Profile?.Id ?? "";
  const known = profiles.some((p) => p.Id === current);

  // force: the same profile again — recompute with its latest settings (after the admin edited it).
  const change = async (profileId: string, force = false) => {
    if (!profileId || (profileId === current && !force)) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ Estimate?: PrintFileEstimateData }>(`print-files/${printFileId}/slicer-profile`, {
        method: "PUT",
        json: { ProfileId: profileId },
      });
      await mutate(["print-file-estimate", printFileId], res.data?.Estimate ?? null, { revalidate: false });
      toast.success(res.message || "Profil slicer diganti.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Gagal mengganti profil slicer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="flex flex-wrap items-center gap-1.5">
      <SlidersHorizontal className="size-3.5 text-ink-soft" />
      <span>Profil slicer</span>
      <span className="relative inline-flex items-center">
        <select
          value={current}
          disabled={saving || profiles.length === 0}
          onChange={(ev) => change(ev.target.value)}
          className="h-7 max-w-56 appearance-none truncate rounded-lg border border-border bg-surface pl-2 pr-6 text-xs font-semibold text-ink outline-none focus:border-brand-purple disabled:opacity-60"
          title="Ganti profil untuk menghitung ulang berat"
        >
          {!known && <option value={current}>{e.Profile?.Name ?? "Setting lama (sebelum master profil)"}</option>}
          {profiles.map((p) => (
            <option key={p.Id} value={p.Id}>
              {p.Name}
              {p.IsDefault ? " (default)" : ""}
              {p.OwnerId ? ` [${isAdmin ? p.OwnerName ?? "seller" : "milik toko"}]` : ""} · infill {p.DefaultInfillPercent}%{p.SupportEnabled ? " · support" : ""}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-1.5 text-[9px] text-ink-soft">▼</span>
      </span>
      {saving ? (
        <Loader2 className="size-3.5 animate-spin text-ink-soft" />
      ) : (
        known && (
          <button
            type="button"
            onClick={() => change(current, true)}
            className="rounded p-0.5 text-ink-soft hover:bg-surface hover:text-brand-purple"
            title="Hitung ulang dengan setelan profil terbaru"
            aria-label="Hitung ulang berat"
          >
            <RefreshCw className="size-3.5" />
          </button>
        )
      )}
    </label>
  );
}

/** "Lihat 3D" → the file's model in a dialog to rotate and zoom, with the size and Setting Slicer next to it. */
export function PrintFile3DButton({ printFileId, estimate: e }: { printFileId: string; estimate: PrintFileEstimateData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-brand-purple/40 bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-brand-purple hover:bg-brand-purple/5"
      >
        <Box className="size-3.5" /> Lihat 3D
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Model 3D" description="Putar, zoom, dan geser untuk mengecek modelnya." size="lg">
        {open && <PrintFile3DViewer printFileId={printFileId} className="h-[55vh] min-h-72" />}
        <div className="mt-3 grid gap-x-6 gap-y-1 text-xs text-ink sm:grid-cols-2">
          <p>
            Dimensi <b>{mm(e.DepthMm)} × {mm(e.WidthMm)} × {mm(e.HeightMm)} mm</b>
          </p>
          <p>
            Berat ± <b>{dec(e.WeightGrams)} g</b> · volume {dec(e.VolumeCm3)} cm³
          </p>
          <p>
            Infill <b>{e.InfillPercentage != null ? `${e.InfillPercentage}%` : "-"}</b> · support{" "}
            <b>{e.Settings?.support_enabled == null ? "-" : e.Settings.support_enabled ? "aktif" : "tidak"}</b>
            {e.Multicolor ? " · multicolor" : ""}
          </p>
          {e.Profile && (
            <p>
              Profil slicer <b>{e.Profile.Name}</b>
            </p>
          )}
          {e.Settings?.client_standard_preset && <p className="text-ink-soft">Proses: {e.Settings.client_standard_preset}</p>}
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">
          Infill, support, dan berat mengikuti profil slicer yang dipilih (ganti di kartu estimasi). Dimensi selalu dari file.
          {e.Model3D?.Reduced &&
            ` Tampilan model disederhanakan (${e.Model3D.Triangles.toLocaleString("id-ID")} dari ${e.Model3D.SourceTriangles.toLocaleString("id-ID")} segitiga) agar ringan dibuka — file aslinya tetap utuh.`}
        </p>
      </Modal>
    </>
  );
}

/** The file's preview image (3MF thumbnail or drawn by the backend) — click to open it full size. */
export function PrintFilePreviewImage({ printFileId, compact = false, className = "mb-2" }: { printFileId: string; compact?: boolean; className?: string }) {
  const src = `/api/backend/print-files/${printFileId}/preview`;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className={`${className} block w-fit`} title="Lihat gambar pratinjau">
      {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the authenticated proxy */}
      <img
        src={src}
        alt="Pratinjau model 3D"
        className={`${compact ? "size-24" : "size-40"} rounded-lg border border-border bg-surface object-contain`}
      />
    </a>
  );
}
