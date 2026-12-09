"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { PackageOpen, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";

/** Backend utils/packing.js — one packing of the master (SystemSettings PACKING_OPTIONS). */
interface PackingRange {
  MinGrams: number;
  /** null = no upper limit. */
  MaxGrams: number | null;
  Price: number;
}
interface PackingOption {
  Id?: string;
  Name: string;
  Description: string;
  IsActive: boolean;
  Ranges: PackingRange[];
}

/** The form keeps numbers as text so a field can be empty while typing. */
interface RangeForm {
  MinGrams: string;
  MaxGrams: string;
  Price: string;
}
interface OptionForm {
  key: string;
  Id?: string;
  Name: string;
  Description: string;
  IsActive: boolean;
  Ranges: RangeForm[];
}

const ENDPOINT = "system-settings/packing-options";

let seq = 0;
const nextKey = () => `k${++seq}`;
const digits = (v: string) => v.replace(/[^0-9]/g, "");
const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;

const toForm = (o: PackingOption): OptionForm => ({
  key: nextKey(),
  Id: o.Id,
  Name: o.Name,
  Description: o.Description ?? "",
  IsActive: o.IsActive,
  Ranges: o.Ranges.map((r) => ({ MinGrams: String(r.MinGrams), MaxGrams: r.MaxGrams === null ? "" : String(r.MaxGrams), Price: String(r.Price) })),
});

const blankOption = (): OptionForm => ({
  key: nextKey(),
  Name: "",
  Description: "",
  IsActive: true,
  Ranges: [{ MinGrams: "0", MaxGrams: "", Price: "" }],
});

/** The cheapest price of an option (for the summary line). */
const cheapest = (o: OptionForm) => {
  const prices = o.Ranges.filter((r) => r.Price !== "").map((r) => Number(r.Price));
  return prices.length ? Math.min(...prices) : null;
};

/**
 * Admin › Master Biaya Packing: the packings the customer picks from at
 * checkout, each priced per range of package weight. At checkout a packing is
 * offered only when one of its ranges covers the order's weight; the cheapest
 * is ticked by default. The fee goes to the seller (it packs the order).
 */
export default function PackingFeesPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { data, isLoading, mutate } = useSWR(isAdmin ? ENDPOINT : null, () => apiFetch<PackingOption[]>(ENDPOINT));
  const [options, setOptions] = useState<OptionForm[] | null>(null);
  const [saving, setSaving] = useState(false);

  // Load the saved master into the form whenever it comes back from the API.
  const saved = data?.data;
  const [synced, setSynced] = useState<PackingOption[] | undefined>(undefined);
  if (saved && saved !== synced) {
    setSynced(saved);
    setOptions(saved.map(toForm));
  }

  if (authLoading) return <FullPageSpinner />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya bisa diakses oleh Super Admin." />;
  }

  const update = (key: string, patch: Partial<OptionForm>) => setOptions((list) => list?.map((o) => (o.key === key ? { ...o, ...patch } : o)) ?? list);
  const updateRange = (key: string, index: number, patch: Partial<RangeForm>) =>
    setOptions((list) => list?.map((o) => (o.key === key ? { ...o, Ranges: o.Ranges.map((r, i) => (i === index ? { ...r, ...patch } : r)) } : o)) ?? list);
  const addRange = (key: string) =>
    setOptions(
      (list) =>
        list?.map((o) => {
          if (o.key !== key) return o;
          // The next range starts right after the last one's maximum.
          const last = o.Ranges[o.Ranges.length - 1];
          const start = last && last.MaxGrams !== "" ? String(Number(last.MaxGrams) + 1) : "";
          return { ...o, Ranges: [...o.Ranges, { MinGrams: start, MaxGrams: "", Price: "" }] };
        }) ?? list,
    );
  const removeRange = (key: string, index: number) =>
    setOptions((list) => list?.map((o) => (o.key === key ? { ...o, Ranges: o.Ranges.filter((_, i) => i !== index) } : o)) ?? list);
  const removeOption = (o: OptionForm) => {
    if (o.Name && !window.confirm(`Hapus packing "${o.Name}"? Pesanan yang sudah memakainya tidak berubah.`)) return;
    setOptions((list) => list?.filter((x) => x.key !== o.key) ?? list);
  };

  const save = async () => {
    if (!options) return;
    // Checked here for a quick message; the backend checks again.
    for (const o of options) {
      const name = o.Name.trim() || "(tanpa nama)";
      if (!o.Name.trim()) return toast.error("Nama packing wajib diisi.");
      if (!o.Ranges.length) return toast.error(`${name}: tambahkan minimal satu range berat.`);
      for (const r of o.Ranges) {
        if (r.MinGrams === "" || r.Price === "") return toast.error(`${name}: isi berat minimal dan harga di setiap range.`);
        if (r.MaxGrams !== "" && Number(r.MaxGrams) < Number(r.MinGrams)) return toast.error(`${name}: berat maksimal harus ≥ berat minimal.`);
      }
    }
    setSaving(true);
    try {
      const payload: PackingOption[] = options.map((o) => ({
        Id: o.Id,
        Name: o.Name.trim(),
        Description: o.Description.trim(),
        IsActive: o.IsActive,
        Ranges: o.Ranges.map((r) => ({ MinGrams: Number(r.MinGrams), MaxGrams: r.MaxGrams === "" ? null : Number(r.MaxGrams), Price: Number(r.Price) })),
      }));
      const res = await apiFetch<PackingOption[]>(ENDPOINT, { method: "PUT", json: { Options: payload } });
      toast.success(res.message || "Master biaya packing disimpan.");
      await mutate(res, { revalidate: false });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan master packing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Master Biaya Packing</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Jenis packing yang bisa dipilih customer saat checkout. Harga tiap packing ditentukan dari <b>berat paket</b> pesanan per toko. Packing
          hanya muncul kalau ada range yang mencakup berat pesanan, dan yang <b>termurah otomatis tercentang</b>. Biaya packing masuk ke{" "}
          <b>pendapatan seller</b> (tanpa PPN dan tanpa potongan fee), dan seller melihat pilihan customer di detail pesanan.
        </p>
      </div>

      {isLoading || !options ? (
        <div className="flex justify-center py-10">
          <Spinner className="size-6" />
        </div>
      ) : (
        <>
          {options.length === 0 && (
            <EmptyState
              icon={PackageOpen}
              title="Belum ada packing"
              description="Selama master kosong, checkout berjalan tanpa pilihan packing. Tambahkan packing pertama di bawah."
            />
          )}

          {options.map((o, index) => {
            const min = cheapest(o);
            return (
              <Card key={o.key}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <PackageOpen className="size-4" />
                    {o.Name.trim() || `Packing #${index + 1}`}
                    {!o.IsActive && <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Nonaktif</span>}
                  </CardTitle>
                  <div className="flex items-center gap-3">
                    {min !== null && <span className="text-xs text-ink-soft">mulai {rupiah(min)}</span>}
                    <Button size="sm" variant="ghost" onClick={() => removeOption(o)} className="text-error">
                      <Trash2 className="size-4" /> Hapus
                    </Button>
                  </div>
                </CardHeader>
                <CardBody className="flex flex-col gap-4">
                  <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
                    <div className="flex flex-col gap-2">
                      <FieldLabel required>Nama packing</FieldLabel>
                      <Input value={o.Name} maxLength={100} onChange={(e) => update(o.key, { Name: e.target.value })} placeholder="mis. Bubble wrap + kardus" />
                    </div>
                    <div className="flex flex-col gap-2">
                      <FieldLabel>Keterangan (dilihat customer)</FieldLabel>
                      <Input
                        value={o.Description}
                        maxLength={300}
                        onChange={(e) => update(o.key, { Description: e.target.value })}
                        placeholder="mis. Aman untuk barang rapuh"
                      />
                    </div>
                    <label className="flex items-center gap-2.5 self-end rounded-xl border border-border bg-surface px-3.5 py-2.5">
                      <Checkbox checked={o.IsActive} onChange={(e) => update(o.key, { IsActive: e.target.checked })} />
                      <span className="text-sm font-medium text-ink">Aktif</span>
                    </label>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel required>Harga per range berat paket</FieldLabel>
                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table className="w-full text-sm">
                        <thead className="bg-surface-muted text-xs text-ink-soft">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold">Berat dari (gram)</th>
                            <th className="px-3 py-2 text-left font-semibold">Sampai (gram)</th>
                            <th className="px-3 py-2 text-left font-semibold">Harga (Rp)</th>
                            <th className="w-10" />
                          </tr>
                        </thead>
                        <tbody>
                          {o.Ranges.map((r, i) => (
                            <tr key={i} className="border-t border-border">
                              <td className="px-3 py-2">
                                <Input inputMode="numeric" value={r.MinGrams} onChange={(e) => updateRange(o.key, i, { MinGrams: digits(e.target.value) })} placeholder="0" />
                              </td>
                              <td className="px-3 py-2">
                                <Input
                                  inputMode="numeric"
                                  value={r.MaxGrams}
                                  onChange={(e) => updateRange(o.key, i, { MaxGrams: digits(e.target.value) })}
                                  placeholder="kosong = tanpa batas"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <Input
                                  inputMode="numeric"
                                  value={r.Price === "" ? "" : Number(r.Price).toLocaleString("id-ID")}
                                  onChange={(e) => updateRange(o.key, i, { Price: digits(e.target.value) })}
                                  placeholder="0"
                                />
                              </td>
                              <td className="px-2 py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => removeRange(o.key, i)}
                                  disabled={o.Ranges.length === 1}
                                  className="rounded p-1 text-ink-soft hover:bg-surface-muted hover:text-error disabled:opacity-30"
                                  aria-label="Hapus range"
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-ink-soft">
                        Range tidak boleh bertumpuk. Berat di luar semua range = packing ini tidak ditawarkan untuk pesanan itu.
                      </p>
                      <Button size="sm" variant="outline" onClick={() => addRange(o.key)}>
                        <Plus className="size-3.5" /> Range
                      </Button>
                    </div>
                  </div>
                </CardBody>
              </Card>
            );
          })}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setOptions((list) => [...(list ?? []), blankOption()])}>
              <Plus className="size-4" /> Tambah Packing
            </Button>
            <Button loading={saving} onClick={save}>
              Simpan Master Packing
            </Button>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Perubahan berlaku untuk <b>checkout berikutnya</b>. Pesanan yang sudah dibuat tetap memakai packing dan biaya saat checkout.
          </div>
        </>
      )}
    </div>
  );
}
