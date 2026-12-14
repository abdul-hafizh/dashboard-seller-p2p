"use client";

import { ChevronDown, ChevronUp, ImageOff, Plus, Trash2 } from "lucide-react";
import type { FieldErrors, UseFormSetValue, UseFormWatch } from "react-hook-form";
import type { FieldConfig } from "@/lib/resources/types";
import { formatCurrency, toPublicAssetUrl } from "@/lib/resources/format";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { FieldLabel, FieldError } from "@/components/ui/FieldLabel";
import { quoteFromMaster, usePriceMaster } from "@/components/pricing/MasterPriceFields";

type FormValues = Record<string, unknown>;

/** One row of the form (inputs keep strings; ResourceForm turns them into numbers). */
export interface VariantRow {
  Id?: string | null;
  VariantName: string;
  Weight: string;
  Stock: string;
  ImagePath: string | null;
}

export const MAX_VARIANTS = 30;

/** The API's Variants → form rows. */
export function variantRowsFrom(raw: unknown): VariantRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v: Record<string, unknown>) => ({
    Id: (v.Id as string) ?? null,
    VariantName: String(v.VariantName ?? ""),
    Weight: v.Weight === null || v.Weight === undefined ? "" : String(v.Weight),
    Stock: v.Stock === null || v.Stock === undefined ? "0" : String(v.Stock),
    ImagePath: (v.ImagePath as string) || null,
  }));
}

/** First problem in the rows, or null (same rules as api-meshy utils/productVariants readVariants). */
export function variantRowsError(rows: VariantRow[]): string | null {
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const name = r.VariantName.trim();
    if (!name) return `Nama varian ${i + 1} wajib diisi`;
    if (seen.has(name.toLowerCase())) return `Nama varian "${name}" dipakai lebih dari sekali`;
    seen.add(name.toLowerCase());
    if (!(Number(r.Weight) > 0)) return `Berat varian "${name}" wajib diisi (gram)`;
    if (r.Stock !== "" && (Number.isNaN(Number(r.Stock)) || Number(r.Stock) < 0)) return `Stok varian "${name}" tidak valid`;
  }
  return null;
}

interface Props {
  field: FieldConfig;
  watch: UseFormWatch<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  errors: FieldErrors<FormValues>;
}

/**
 * Varian produk (one level: "Merah", "Biru Besar", …). Each has its own
 * weight (→ price from the Master Harga, like the product), stock and photo
 * picked from the product's photos. Empty = a product without variants.
 */
export function ProductVariantsField({ field, watch, setValue, errors }: Props) {
  const rows = (watch(field.name) as VariantRow[] | undefined) ?? [];
  const images = (watch("ImagePaths") as string[] | undefined) ?? [];
  const material = String(watch("MaterialName") ?? "");
  const { data } = usePriceMaster();
  const master = data?.data;
  const error = errors[field.name]?.message as string | undefined;

  const set = (next: VariantRow[]) => setValue(field.name, next, { shouldDirty: true, shouldValidate: Boolean(error) });
  const patch = (i: number, change: Partial<VariantRow>) => set(rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const move = (i: number, to: number) => {
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[i], next[to]] = [next[to], next[i]];
    set(next);
  };

  return (
    <div className="rounded-xl border border-border p-3.5">
      <FieldLabel>{field.label}</FieldLabel>
      <p className="-mt-1 mb-3 text-xs text-ink-faint">
        Opsional. Isi jika produk punya beberapa pilihan, misalnya warna atau ukuran. Tiap varian punya berat (menentukan harga
        dan ongkir), stok, dan foto sendiri. Kosongkan jika produk hanya satu jenis.
      </p>

      {rows.length > 0 && (
        <div className="flex flex-col gap-3">
          {rows.map((r, i) => {
            const quote = quoteFromMaster(master, material, Number(r.Weight));
            return (
              <div key={r.Id ?? `new-${i}`} className="rounded-xl border border-border bg-surface-muted/40 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-ink-soft">Varian {i + 1}</p>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Naikkan">
                      <ChevronUp className="size-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => move(i, i + 1)} disabled={i === rows.length - 1} aria-label="Turunkan">
                      <ChevronDown className="size-4" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => set(rows.filter((_, j) => j !== i))} aria-label="Hapus varian">
                      <Trash2 className="size-4 text-error" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-soft">Nama varian</label>
                    <Input value={r.VariantName} maxLength={60} placeholder="Merah" onChange={(e) => patch(i, { VariantName: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-soft">Berat (gram)</label>
                    <Input type="number" min={1} value={r.Weight} placeholder="250" onChange={(e) => patch(i, { Weight: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-ink-soft">Stok</label>
                    <Input type="number" min={0} value={r.Stock} placeholder="0" onChange={(e) => patch(i, { Stock: e.target.value })} />
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-ink-soft">
                  {!material
                    ? "Pilih bahan untuk melihat harga."
                    : !(Number(r.Weight) > 0)
                      ? "Isi berat untuk menghitung harga."
                      : quote
                        ? <>Harga jual: <span className="font-bold text-ink">{formatCurrency(quote.unitPrice)}</span></>
                        : `Harga ${material} untuk ${r.Weight} gram belum diatur admin.`}
                </p>

                <div className="mt-2">
                  <p className="mb-1 text-[11px] font-semibold text-ink-soft">Foto varian</p>
                  {images.length === 0 ? (
                    <p className="text-xs text-ink-faint">Upload gambar produk dulu, lalu pilih salah satunya untuk varian ini.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => patch(i, { ImagePath: null })}
                        className={`flex size-11 items-center justify-center rounded-lg border text-ink-faint ${!r.ImagePath ? "border-brand-purple ring-2 ring-brand-purple/30" : "border-border"}`}
                        title="Pakai gambar utama produk"
                      >
                        <ImageOff className="size-4" />
                      </button>
                      {images.map((img) => (
                        <button
                          key={img}
                          type="button"
                          onClick={() => patch(i, { ImagePath: img })}
                          className={`size-11 overflow-hidden rounded-lg border ${r.ImagePath === img ? "border-brand-purple ring-2 ring-brand-purple/30" : "border-border"}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file, same as the product photos */}
                          <img src={toPublicAssetUrl(img) ?? ""} alt="" className="size-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                  {r.ImagePath && !images.includes(r.ImagePath) && (
                    <p className="mt-1 text-xs text-brand-orange-deep">Foto ini sudah dihapus dari gambar produk — pilih foto lain.</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        disabled={rows.length >= MAX_VARIANTS}
        onClick={() => set([...rows, { Id: null, VariantName: "", Weight: "", Stock: "0", ImagePath: null }])}
      >
        <Plus className="size-4" /> Tambah Varian
      </Button>
      {rows.length > 0 && (
        <p className="mt-2 text-xs text-ink-faint">
          Berat dan stok di bawah tidak dipakai selama ada varian. Harga produk di market tampil &quot;mulai dari&quot; harga varian termurah.
        </p>
      )}
      <FieldError message={error} />
    </div>
  );
}
