"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { ShieldAlert, Undo2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";

/** Backend utils/returnSettings.js (SystemSettings RETURN_SETTINGS). */
interface ReturnSettings {
  WindowDays: number;
  ShipBackDays: number;
}

type Form = { WindowDays: string; ShipBackDays: string };

const ENDPOINT = "order-returns/settings";

const toForm = (s: ReturnSettings): Form => ({ WindowDays: String(s.WindowDays), ShipBackDays: String(s.ShipBackDays) });

/** Admin › Pengaturan Retur: the time limits. An approved return is always refunded in full. */
export default function ReturnSettingsPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { data, isLoading, mutate } = useSWR(isAdmin ? ENDPOINT : null, () => apiFetch<ReturnSettings>(ENDPOINT));
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const settings = data?.data;
  const [synced, setSynced] = useState<ReturnSettings | undefined>(undefined);
  if (settings && settings !== synced) {
    setSynced(settings);
    setForm(toForm(settings));
  }

  if (authLoading) return <FullPageSpinner />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya bisa diakses oleh Super Admin." />;
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  const save = async () => {
    if (!form) return;
    const windowDays = Number(form.WindowDays);
    const shipBackDays = Number(form.ShipBackDays);
    if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 60) return toast.error("Batas pengajuan harus 1–60 hari.");
    if (!Number.isInteger(shipBackDays) || shipBackDays < 1 || shipBackDays > 30) return toast.error("Batas kirim balik harus 1–30 hari.");
    setSaving(true);
    try {
      const res = await apiFetch<ReturnSettings>(ENDPOINT, { method: "PUT", json: { WindowDays: windowDays, ShipBackDays: shipBackDays } });
      toast.success(res.message || "Pengaturan retur disimpan.");
      mutate(res, { revalidate: false });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan pengaturan retur.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Pengaturan Retur</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Retur yang disetujui dikembalikan <b>penuh</b>: seluruh yang dibayar customer, termasuk ongkir pesanan, tanpa potongan. Ongkir kirim balik
          barang ditanggung customer. Lihat pengajuan di menu{" "}
          <Link href="/dashboard/returns" className="font-semibold text-brand-purple hover:underline">
            Pengembalian
          </Link>
          .
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Undo2 className="size-4" /> Batas Waktu
          </CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-5">
          {(isLoading && !data) || !form ? (
            <div className="flex justify-center py-6">
              <Spinner className="size-6" />
            </div>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <FieldLabel required>Batas pengajuan retur (hari)</FieldLabel>
                  <Input type="number" min={1} max={60} value={form.WindowDays} onChange={(e) => set("WindowDays", e.target.value)} />
                  <p className="text-xs text-ink-soft">Sejak pesanan selesai. 1–60 hari.</p>
                </div>

                <div className="flex flex-col gap-2">
                  <FieldLabel required>Batas kirim balik barang (hari)</FieldLabel>
                  <Input type="number" min={1} max={30} value={form.ShipBackDays} onChange={(e) => set("ShipBackDays", e.target.value)} />
                  <p className="text-xs text-ink-soft">Sejak toko menyetujui. Ditampilkan ke customer sebagai batas waktu. 1–30 hari.</p>
                </div>
              </div>

              <div>
                <Button loading={saving} onClick={save}>
                  Simpan Pengaturan Retur
                </Button>
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
