"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Bike, Store, Timer, AlertTriangle } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";

type CollectionMethod = "pickup" | "drop_off";

interface CourierOptions {
  CollectionMethods: CollectionMethod[];
  Known: boolean;
  Booked: boolean;
  /** Instant courier (Gojek, Grab, …): the seller may set a packing time first. */
  Instant?: boolean;
  CanSchedule?: boolean;
  PackingMinutes?: number[];
  /** When the courier is booked automatically (null = no timer running). */
  ScheduledAt?: string | null;
  /** Why the last automatic booking failed. */
  LastError?: string | null;
}

/** "12:05" left until `at`, ticking every second; null once it's reached. */
function useCountdown(at: string | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [at]);
  if (!at) return null;
  const left = Math.max(0, Math.round((new Date(at).getTime() - now) / 1000));
  if (left === 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

const clock = (at: string) => new Date(at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

const OPTIONS: { value: CollectionMethod; title: string; description: string; icon: typeof Bike }[] = [
  { value: "pickup", title: "Dijemput kurir", description: "Kurir datang mengambil paket ke alamat toko.", icon: Bike },
  { value: "drop_off", title: "Antar ke agen kurir", description: "Anda mengantar paket ke agen/counter kurir terdekat.", icon: Store },
];

export const collectionMethodLabel = (m?: string | null) =>
  m === "drop_off" ? "Diantar ke agen kurir" : m === "pickup" ? "Dijemput kurir" : null;

/**
 * "Pesan Kurir" — a paid courier order isn't booked at Biteship until the
 * seller chooses how the parcel reaches the courier: picked up from the store,
 * or dropped off at a courier agent. The waybill (resi) is issued on booking.
 * Instant couriers can instead get a packing time (10–30 minutes): the courier
 * is then booked automatically when it runs out.
 */
export function BookCourierPanel({ orderId, onBooked }: { orderId: string; onBooked: () => void }) {
  const { data, mutate } = useSWR(
    ["courier-options", orderId],
    () => apiFetch<CourierOptions>(`orders/${orderId}/courier-options`),
    // While a packing timer runs, look again now and then: the server books the courier when it ends.
    { refreshInterval: (latest) => (latest?.data.ScheduledAt ? 15000 : 0) },
  );
  const options = data?.data;
  const supported = options?.CollectionMethods ?? ["pickup", "drop_off"];
  const [method, setMethod] = useState<CollectionMethod>("pickup");
  const [booking, setBooking] = useState(false);
  const [minutes, setMinutes] = useState(10);
  const [scheduling, setScheduling] = useState(false);
  const chosen = supported.includes(method) ? method : supported[0];
  const scheduledAt = options?.ScheduledAt ?? null;
  const left = useCountdown(scheduledAt);

  // The timer booked the courier: refresh the order page (once).
  const bookedSeen = useRef(false);
  useEffect(() => {
    if (!options?.Booked || bookedSeen.current) return;
    bookedSeen.current = true;
    onBooked();
  }, [options?.Booked, onBooked]);

  const schedule = async () => {
    setScheduling(true);
    try {
      const res = await apiFetch(`orders/${orderId}/schedule-courier`, { method: "POST", json: { Minutes: minutes } });
      toast.success(res.message || "Waktu pengemasan diatur");
      await mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal mengatur waktu pengemasan.");
    } finally {
      setScheduling(false);
    }
  };

  const cancelSchedule = async () => {
    setScheduling(true);
    try {
      const res = await apiFetch(`orders/${orderId}/schedule-courier`, { method: "DELETE" });
      toast.success(res.message || "Jadwal dibatalkan");
      await mutate();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal membatalkan jadwal.");
    } finally {
      setScheduling(false);
    }
  };

  const book = async () => {
    setBooking(true);
    try {
      const res = await apiFetch(`orders/${orderId}/book-courier`, { method: "POST", json: { CollectionMethod: chosen } });
      toast.success(res.message || "Kurir berhasil dipesan");
      onBooked();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Gagal memesan kurir.");
    } finally {
      setBooking(false);
    }
  };

  // Instant courier with a packing timer running: the countdown instead of the booking form.
  if (scheduledAt) {
    return (
      <div className="mt-1 flex flex-col gap-2 rounded-xl border border-brand-purple/40 bg-brand-purple/5 p-3">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Timer className="size-4 text-brand-purple" />
          {left ? (
            <>
              Kurir instan dipesan otomatis dalam <span className="tabular-nums text-brand-purple">{left}</span>
            </>
          ) : (
            "Memesan kurir instan..."
          )}
        </p>
        <p className="text-xs text-ink-soft">
          Waktu pengemasan sampai pukul {clock(scheduledAt)}. Setelah itu kurir dipesan dan datang menjemput paket ke toko.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={book} loading={booking} disabled={scheduling}>
            Paket Siap, Pesan Sekarang
          </Button>
          <Button size="sm" variant="outline" onClick={cancelSchedule} loading={scheduling} disabled={booking}>
            Batalkan Jadwal
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-1 flex flex-col gap-2 rounded-xl border border-brand-orange/40 bg-brand-orange/5 p-3">
      {options?.LastError && (
        <p className="flex items-start gap-1.5 rounded-lg bg-error/10 px-2.5 py-2 text-xs text-error">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>Kurir gagal dipesan otomatis: {options.LastError}. Pesan kurir secara manual di bawah.</span>
        </p>
      )}
      {options?.CanSchedule && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Timer className="size-4 text-brand-purple" />
            Kurir instan — atur waktu pengemasan
          </p>
          <p className="text-xs text-ink-soft">Kemas paket dulu. Saat waktunya habis, kurir instan dipesan otomatis dan menjemput ke toko.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="w-32" aria-label="Waktu pengemasan">
              {(options.PackingMinutes ?? [10, 15, 20, 25, 30]).map((m) => (
                <option key={m} value={m}>
                  {m} menit
                </option>
              ))}
            </Select>
            <Button size="sm" variant="outline" onClick={schedule} loading={scheduling} disabled={booking}>
              Mulai Waktu Pengemasan
            </Button>
          </div>
        </div>
      )}
      <p className="text-xs font-semibold text-ink">Pesan kurir — bagaimana paket diserahkan ke kurir?</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o) => {
          const available = supported.includes(o.value);
          const active = chosen === o.value;
          return (
            <label
              key={o.value}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm ${
                !available ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              } ${active ? "border-brand-purple bg-brand-purple/5" : "border-border bg-surface"}`}
            >
              <input
                type="radio"
                name={`collection-${orderId}`}
                className="mt-1 accent-brand-purple"
                checked={active}
                disabled={!available}
                onChange={() => setMethod(o.value)}
              />
              <o.icon className="mt-0.5 size-4 shrink-0 text-ink-soft" />
              <span>
                <span className="block font-semibold text-ink">{o.title}</span>
                <span className="block text-xs text-ink-soft">
                  {available ? o.description : "Tidak didukung kurir pilihan customer."}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      <Button size="sm" className="w-fit" onClick={book} loading={booking} disabled={!chosen}>
        Pesan Kurir
      </Button>
      <p className="text-xs text-ink-faint">Nomor resi dan label terbit setelah kurir dipesan. Customer melihat status &quot;Dikemas&quot; sampai paket dikirim.</p>
    </div>
  );
}
