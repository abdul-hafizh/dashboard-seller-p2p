"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Truck, MapPin } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatDateTime } from "@/lib/resources/format";

// Resi retur issued by the customer through Petope (Biteship, drop off at an
// agent): courier, resi, status, the cost deducted from the refund, its label
// and — on "Lacak" — the courier's journey (GET order-returns/:id/tracking).

export interface ReturnShipment {
  CourierName: string;
  CourierServiceName: string | null;
  WaybillId: string | null;
  ShippingCost: number;
  Status: string;
  StatusLabel: string;
  LabelAvailable: boolean;
  CreatedAt: string;
  PickedUpAt: string | null;
  DeliveredAt: string | null;
}

/** Banding toko on a return (see api-meshy utils/returnAppeal). */
export interface ReturnAppeal {
  Status: "PENDING" | "UPHELD" | "DENIED";
  StatusLabel: string;
  Reason: string;
  DecisionNote: string | null;
  CreatedAt: string;
  DecidedAt: string | null;
}

interface TrackingEntry {
  status?: string | null;
  note?: string | null;
  updated_at?: string | null;
  images?: string[];
}

interface ReturnTracking {
  status: string;
  statusLabel: string;
  history: TrackingEntry[];
}

export function ReturnShipmentPanel({ returnId, shipment }: { returnId: string; shipment: ReturnShipment }) {
  const [tracking, setTracking] = useState<ReturnTracking | null>(null);
  const [loading, setLoading] = useState(false);

  const track = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ReturnTracking>(`order-returns/${returnId}/tracking`);
      setTracking(res.data);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal melacak resi retur.");
    } finally {
      setLoading(false);
    }
  };

  const statusLabel = tracking?.statusLabel ?? shipment.StatusLabel;
  const delivered = (tracking?.status ?? shipment.Status) === "DELIVERED";

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-border p-2.5 text-sm text-ink">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5">
          <Truck className="size-4 text-ink-soft" />
          Resi retur <b>{shipment.CourierName}</b>
          {shipment.CourierServiceName ? ` ${shipment.CourierServiceName}` : ""}
          {shipment.WaybillId && (
            <>
              {" "}
              · <b className="font-mono">{shipment.WaybillId}</b>
            </>
          )}
        </span>
        <Badge tone={delivered ? "success" : "info"}>{statusLabel}</Badge>
      </div>
      <p className="text-xs text-ink-soft">
        Ongkir {formatCurrency(shipment.ShippingCost)} (dipotong dari dana retur) · diterbitkan {formatDateTime(shipment.CreatedAt)}
        {shipment.DeliveredAt ? ` · sampai ${formatDateTime(shipment.DeliveredAt)}` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" type="button" variant="outline" onClick={track} loading={loading}>
          <MapPin className="size-4" /> {tracking ? "Perbarui Lacak" : "Lacak Resi Retur"}
        </Button>
        {shipment.LabelAvailable && (
          <a
            href={`/api/backend/order-returns/${returnId}/label`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-brand-purple underline underline-offset-2"
          >
            Lihat label
          </a>
        )}
      </div>
      {tracking &&
        (tracking.history.length === 0 ? (
          <p className="text-xs text-ink-soft">Belum ada riwayat perjalanan dari kurir.</p>
        ) : (
          <ol className="space-y-2 border-l border-border pl-3">
            {tracking.history.map((h, i) => (
              <li key={`${h.status}-${h.updated_at}-${i}`} className="text-xs">
                <p className="text-ink">{h.note || h.status}</p>
                {h.updated_at && <p className="text-ink-faint">{formatDateTime(h.updated_at)}</p>}
                {!!h.images?.length && (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {h.images.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="Foto kurir" className="size-16 rounded border border-border object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        ))}
    </div>
  );
}

/** The store's appeal and the admin's decision. */
export function ReturnAppealNote({ appeal }: { appeal: ReturnAppeal }) {
  const tone =
    appeal.Status === "PENDING"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : appeal.Status === "UPHELD"
        ? "border-info/30 bg-info/5 text-ink"
        : "border-error/30 bg-error/5 text-ink";
  return (
    <div className={`mt-3 space-y-0.5 rounded-lg border p-2.5 text-xs ${tone}`}>
      <p className="font-bold">⚖️ {appeal.StatusLabel}</p>
      <p>
        Alasan banding toko: {appeal.Reason} <span className="text-ink-faint">({formatDateTime(appeal.CreatedAt)})</span>
      </p>
      {appeal.DecisionNote && (
        <p>
          Keputusan admin: {appeal.DecisionNote}
          {appeal.DecidedAt ? <span className="text-ink-faint"> ({formatDateTime(appeal.DecidedAt)})</span> : null}
        </p>
      )}
    </div>
  );
}
