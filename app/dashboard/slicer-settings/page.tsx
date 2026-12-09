"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Lock, Plus, ShieldAlert, SlidersHorizontal, Star, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";

/** Backend utils/slicerSettings.js — one profile of the master (SystemSettings SLICER_PROFILES). */
interface SlicerProfile {
  Id: string;
  Name: string;
  IsDefault: boolean;
  /** null = the admin's profile (every store sees it); else the seller who made it. */
  OwnerId: string | null;
  OwnerName: string;
  IsOwn: boolean;
  /** Admin: every profile; seller: only its own. */
  CanEdit: boolean;
  DefaultInfillPercent: number;
  SupportEnabled: boolean;
  SupportPercent: number;
  PrinterProfile: string;
  MaterialName: string;
  MaterialDensity: number;
  ProcessName: string;
  SupportType: string;
  Notes: string;
  // Fixed by the layer-slicing engine (shown, not editable).
  LayerHeightMm: number;
  Walls: number;
  TopShellLayers: number;
  BottomShellLayers: number;
  InfillPattern: string;
}

interface PrinterProfileOption {
  Key: string;
  Printer: string;
  Flush: string;
  PurgePerSwapGrams: number;
}

const ENDPOINT = "slicer-settings/profiles";
const NEW = "__new__";
const ALL = "__all__";
const ADMIN_OWNED = "__admin__";

type Form = Record<"Name" | "DefaultInfillPercent" | "SupportPercent" | "MaterialDensity" | "MaterialName" | "ProcessName" | "SupportType" | "Notes" | "PrinterProfile", string> & {
  SupportEnabled: boolean;
};

const toForm = (s: SlicerProfile): Form => ({
  Name: s.Name,
  DefaultInfillPercent: String(s.DefaultInfillPercent),
  SupportEnabled: s.SupportEnabled,
  SupportPercent: String(s.SupportPercent),
  PrinterProfile: s.PrinterProfile,
  MaterialName: s.MaterialName,
  MaterialDensity: String(s.MaterialDensity),
  ProcessName: s.ProcessName,
  SupportType: s.SupportType,
  Notes: s.Notes ?? "",
});

/** A new profile starts as a copy of the default one, with an empty name. */
const newForm = (base?: SlicerProfile): Form => (base ? { ...toForm(base), Name: "", Notes: "" } : {
  Name: "",
  DefaultInfillPercent: "20",
  SupportEnabled: false,
  SupportPercent: "11",
  PrinterProfile: "kobra_x",
  MaterialName: "Anycubic PLA",
  MaterialDensity: "1.24",
  ProcessName: "0.20mm Standard @AC KX",
  SupportType: "Tree(auto)",
  Notes: "",
});

const decimal = (v: number) => String(v).replace(".", ",");
const parseDecimal = (v: string) => Number(String(v).replace(",", "."));

/**
 * Setting Slicer: the master of slicer profiles. One profile = one set-up; the
 * default one (an admin profile) is used for AI designs and new print files,
 * and the store (or admin) can pick another per print file in the order detail
 * / Pesanan Custom. Each seller makes and manages its own profiles and sees the
 * admin's (read-only), never another seller's; the admin sees and edits all.
 */
export default function SlicerSettingsPage() {
  const { isAdmin, isMerchant, loading: authLoading } = useAuth();
  const { data, isLoading, mutate } = useSWR(isAdmin || isMerchant ? ENDPOINT : null, () => apiFetch<SlicerProfile[]>(ENDPOINT));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState<"save" | "default" | "delete" | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<string>(ALL);

  const profiles = data?.data ?? [];
  // Admin: filter the list by who made the profile.
  const owners = [...new Map(profiles.filter((p) => p.OwnerId).map((p) => [p.OwnerId as string, p.OwnerName])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const listed = profiles.filter((p) =>
    ownerFilter === ALL ? true : ownerFilter === ADMIN_OWNED ? !p.OwnerId : p.OwnerId === ownerFilter,
  );
  const printers = ((data?.meta as { profiles?: PrinterProfileOption[] } | undefined)?.profiles ?? []) as PrinterProfileOption[];
  const defaultProfile = profiles.find((p) => p.IsDefault) ?? profiles[0];
  const editing = selectedId === NEW ? null : profiles.find((p) => p.Id === selectedId) ?? defaultProfile ?? null;
  // The open profile can be changed (a new one always can).
  const readOnly = selectedId !== NEW && !editing?.CanEdit;

  // Open the default profile once the list arrives.
  if (!form && editing) {
    setSelectedId(editing.Id);
    setForm(toForm(editing));
  }

  if (authLoading) return <FullPageSpinner />;
  if (!isAdmin && !isMerchant) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya untuk admin dan seller." />;
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const open = (p: SlicerProfile) => {
    setSelectedId(p.Id);
    setForm(toForm(p));
  };
  // A new profile starts as a copy of the open one (else the default).
  const openNew = () => {
    const base = editing ?? defaultProfile;
    setSelectedId(NEW);
    setForm(newForm(base));
  };

  const save = async () => {
    if (!form) return;
    const name = form.Name.trim();
    const infill = Number(form.DefaultInfillPercent);
    const support = parseDecimal(form.SupportPercent);
    const density = parseDecimal(form.MaterialDensity);
    if (!name) return toast.error("Nama profil wajib diisi.");
    if (!Number.isInteger(infill) || infill < 5 || infill > 100) return toast.error("Infill harus bilangan bulat 5–100%.");
    if (!Number.isFinite(support) || support < 0 || support > 100) return toast.error("Persentase support harus 0–100%.");
    if (!Number.isFinite(density) || density < 0.5 || density > 3) return toast.error("Densitas bahan harus 0,5–3 g/cm³.");
    setBusy("save");
    try {
      const isNew = selectedId === NEW;
      const res = await apiFetch<SlicerProfile[]>(isNew ? ENDPOINT : `${ENDPOINT}/${editing?.Id}`, {
        method: isNew ? "POST" : "PUT",
        json: {
          Name: name,
          DefaultInfillPercent: infill,
          SupportEnabled: form.SupportEnabled,
          SupportPercent: support,
          PrinterProfile: form.PrinterProfile,
          MaterialName: form.MaterialName,
          MaterialDensity: density,
          ProcessName: form.ProcessName,
          SupportType: form.SupportType,
          Notes: form.Notes,
        },
      });
      toast.success(res.message || "Profil disimpan.");
      await mutate(res, { revalidate: false });
      const saved = isNew
        ? (res.data ?? []).find((p) => p.Name.toLowerCase() === name.toLowerCase() && (isAdmin ? !p.OwnerId : p.IsOwn))
        : (res.data ?? []).find((p) => p.Id === editing?.Id);
      if (saved) open(saved);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan profil.");
    } finally {
      setBusy(null);
    }
  };

  const makeDefault = async () => {
    if (!editing) return;
    setBusy("default");
    try {
      const res = await apiFetch<SlicerProfile[]>(`${ENDPOINT}/${editing.Id}/default`, { method: "PUT" });
      toast.success(res.message || "Profil default diganti.");
      await mutate(res, { revalidate: false });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal mengganti profil default.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!editing || !window.confirm(`Hapus profil "${editing.Name}"?`)) return;
    setBusy("delete");
    try {
      const res = await apiFetch<SlicerProfile[]>(`${ENDPOINT}/${editing.Id}`, { method: "DELETE" });
      toast.success(res.message || "Profil dihapus.");
      await mutate(res, { revalidate: false });
      const next = (res.data ?? []).find((p) => p.IsDefault) ?? res.data?.[0];
      if (next) open(next);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menghapus profil.");
    } finally {
      setBusy(null);
    }
  };

  const fixedFrom = defaultProfile;
  const fixed: [string, string][] = fixedFrom
    ? [
        ["Tinggi layer", `${decimal(fixedFrom.LayerHeightMm)} mm`],
        ["Dinding (walls)", `${fixedFrom.Walls}`],
        ["Top / bottom shell", `${fixedFrom.TopShellLayers} / ${fixedFrom.BottomShellLayers} layer`],
        ["Pola infill", fixedFrom.InfillPattern],
      ]
    : [];
  const printerName = (key: string) => printers.find((p) => p.Key === key)?.Printer.replace(/ 0\.4 nozzle$/, "") ?? key;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Setting Slicer</h1>
        {!isAdmin && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-surface-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">
            <Lock className="size-3.5" /> Profil buatan admin hanya bisa dilihat. Profil buatan tokomu bisa kamu ubah dan hapus — toko lain tidak bisa melihatnya.
          </p>
        )}
        <p className="mt-1 text-sm text-ink-soft">
          Master profil slicer untuk <b>menghitung estimasi berat</b>. Satu profil = satu setelan. Profil <b>default</b> dipakai untuk desain AI
          dan file siap print yang baru masuk; seller dan admin bisa memilih profil lain per file di detail pesanan dan Pesanan Custom. Dimensi
          selalu diukur dari file, jadi tidak terpengaruh profil — yang berubah berat (dan harganya).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <Card className="h-fit">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <SlidersHorizontal className="size-4" /> Profil
            </CardTitle>
            {(isAdmin || isMerchant) && (
              <Button size="sm" variant="outline" onClick={openNew}>
                <Plus className="size-3.5" /> Baru
              </Button>
            )}
          </CardHeader>
          <CardBody className="flex flex-col gap-1.5">
            {isLoading && !data ? (
              <div className="flex justify-center py-6">
                <Spinner className="size-6" />
              </div>
            ) : (
              <>
                {isAdmin && owners.length > 0 && (
                  <Select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="mb-1">
                    <option value={ALL}>Semua pembuat</option>
                    <option value={ADMIN_OWNED}>Admin</option>
                    {owners.map(([id, ownerName]) => (
                      <option key={id} value={id}>
                        {ownerName}
                      </option>
                    ))}
                  </Select>
                )}
                {listed.length === 0 && <p className="py-2 text-center text-xs text-ink-soft">Belum ada profil.</p>}
                {listed.map((p) => {
                  const active = selectedId === p.Id;
                  return (
                    <button
                      key={p.Id}
                      type="button"
                      onClick={() => open(p)}
                      className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                        active ? "border-brand-purple bg-brand-purple/5" : "border-border hover:bg-surface-muted"
                      }`}
                    >
                      <span className="flex w-full items-center gap-1.5 text-sm font-semibold text-ink">
                        <span className="truncate">{p.Name}</span>
                        {p.IsDefault && (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Star className="size-2.5" /> Default
                          </span>
                        )}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          p.OwnerId ? "bg-brand-purple/10 text-brand-purple" : "bg-surface-muted text-ink-soft"
                        }`}
                      >
                        {p.OwnerId ? (p.IsOwn ? "Milik toko kamu" : `Seller: ${p.OwnerName}`) : "Admin"}
                      </span>
                      <span className="text-[11px] text-ink-soft">
                        Infill {p.DefaultInfillPercent}% · {p.SupportEnabled ? `support ${decimal(p.SupportPercent)}%` : "tanpa support"} ·{" "}
                        {printerName(p.PrinterProfile)} · {p.MaterialName}
                      </span>
                    </button>
                  );
                })}
                {selectedId === NEW && (
                  <div className="rounded-xl border border-dashed border-brand-purple px-3 py-2 text-sm font-semibold text-brand-purple">Profil baru…</div>
                )}
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {selectedId === NEW ? "Profil baru" : editing ? `${readOnly ? "Profil" : "Ubah profil"}: ${editing.Name}` : "Profil"}
              {editing && selectedId !== NEW && (
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
                  Dibuat oleh {editing.OwnerId ? (editing.IsOwn ? "toko kamu" : editing.OwnerName) : "Admin"}
                </span>
              )}
              {editing?.IsDefault && selectedId !== NEW && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  <Star className="size-3" /> Default
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-5">
            {!form ? (
              <div className="flex justify-center py-6">
                <Spinner className="size-6" />
              </div>
            ) : (
              <>
                <fieldset disabled={readOnly} className="grid gap-5 md:grid-cols-2">
                  <div className="flex flex-col gap-2 md:col-span-2">
                    <FieldLabel required>Nama profil</FieldLabel>
                    <Input value={form.Name} maxLength={60} onChange={(e) => set("Name", e.target.value)} placeholder="mis. Standar 20% · Kuat 50% + support" />
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel required>Infill (%)</FieldLabel>
                    <Input type="number" min={5} max={100} step="1" value={form.DefaultInfillPercent} onChange={(e) => set("DefaultInfillPercent", e.target.value)} />
                    <p className="text-xs text-ink-soft">5–100%. Desain AI yang sudah dibuat tetap memakai infill saat dibuat.</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel required>Profil printer</FieldLabel>
                    <Select value={form.PrinterProfile} onChange={(e) => set("PrinterProfile", e.target.value)}>
                      {printers.map((p) => (
                        <option key={p.Key} value={p.Key}>
                          {p.Printer} — {p.Flush}
                        </option>
                      ))}
                    </Select>
                    <p className="text-xs text-ink-soft">
                      Menentukan limbah bilas per ganti warna (multicolor):{" "}
                      {printers.map((p) => `${p.Printer.replace(/ 0\.4 nozzle$/, "")} ${decimal(p.PurgePerSwapGrams)} g`).join(" · ")}.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel>Support</FieldLabel>
                    <label className="flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                      <Checkbox checked={form.SupportEnabled} onChange={(e) => set("SupportEnabled", e.target.checked)} />
                      <span className="text-sm font-medium text-ink">Hitung dengan support</span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-ink-soft">Berat support (% dari model)</span>
                        <Input inputMode="decimal" value={form.SupportPercent} onChange={(e) => set("SupportPercent", e.target.value)} />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-ink-soft">Jenis support</span>
                        <Input value={form.SupportType} onChange={(e) => set("SupportType", e.target.value)} placeholder="Tree(auto)" />
                      </div>
                    </div>
                    <p className="text-xs text-ink-soft">Saat support aktif, beratnya diperkirakan sebagai persentase dari berat model.</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel required>Bahan</FieldLabel>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-ink-soft">Nama bahan</span>
                        <Input value={form.MaterialName} onChange={(e) => set("MaterialName", e.target.value)} placeholder="Anycubic PLA" />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-ink-soft">Densitas (g/cm³)</span>
                        <Input inputMode="decimal" value={form.MaterialDensity} onChange={(e) => set("MaterialDensity", e.target.value)} placeholder="1.24" />
                      </div>
                    </div>
                    <p className="text-xs text-ink-soft">PLA ± 1,24 · PETG ± 1,27 · ABS ± 1,04 · TPU ± 1,21 g/cm³. Dipakai untuk berat dan panjang filamen (1,75 mm).</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel>Nama proses (ditampilkan ke seller)</FieldLabel>
                    <Input value={form.ProcessName} onChange={(e) => set("ProcessName", e.target.value)} placeholder="0.20mm Standard @AC KX" />
                    <p className="text-xs text-ink-soft">Nama preset proses di Anycubic Slicer Next yang sebaiknya dipilih seller.</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <FieldLabel>Catatan</FieldLabel>
                    <Textarea rows={3} value={form.Notes} onChange={(e) => set("Notes", e.target.value)} placeholder="Catatan internal (opsional)" />
                  </div>
                </fieldset>

                <div className="rounded-xl border border-border bg-surface-muted/60 p-3">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Lock className="size-3.5 text-ink-soft" /> Setelan tetap untuk semua profil (dikunci mesin hitung)
                  </p>
                  <div className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                    {fixed.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3">
                        <span className="text-ink-soft">{k}</span>
                        <b className="text-ink">{v}</b>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-ink-faint">
                    Mesin pengiris layer sudah dikalibrasi dengan setelan ini. Mengubahnya butuh kalibrasi ulang di backend, jadi belum bisa diatur dari sini.
                  </p>
                </div>

                {!readOnly && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Mengubah profil berlaku untuk <b>perhitungan berikutnya</b> (file baru, desain AI baru, atau saat profil dipilih ulang pada file).
                  Berat yang sudah tersimpan — dan harga pesanan yang sudah dibuat — tidak ikut berubah.
                </div>
                )}

                {!readOnly && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button loading={busy === "save"} onClick={save}>
                    {selectedId === NEW ? "Tambah Profil" : "Simpan Profil"}
                  </Button>
                  {selectedId === NEW ? (
                    <Button variant="outline" onClick={() => defaultProfile && open(defaultProfile)}>
                      Batal
                    </Button>
                  ) : (
                    editing &&
                    !editing.IsDefault && (
                      <>
                        {/* The default serves every store: admin only, admin profiles only. */}
                        {isAdmin && !editing.OwnerId && (
                          <Button variant="outline" loading={busy === "default"} onClick={makeDefault}>
                            <Star className="size-4" /> Jadikan Default
                          </Button>
                        )}
                        <Button variant="outline" loading={busy === "delete"} onClick={remove} className="text-error">
                          <Trash2 className="size-4" /> Hapus
                        </Button>
                      </>
                    )
                  )}
                </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
