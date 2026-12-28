"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { toast } from "sonner";
import { Scale, Undo2, CheckCircle2, XCircle, Banknote, Search, PackageCheck, Settings2, Truck, MessageCircle, Info } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { formatCurrency, formatDateTime } from "@/lib/resources/format";
import { ALL_TIME, PeriodFilter, periodQuery, type Period } from "@/components/ui/PeriodFilter";
import { ExportButton } from "@/components/ui/ExportButton";
import { ReturnShipmentPanel, ReturnAppealNote, type ReturnShipment, type ReturnAppeal } from "@/components/orders/ReturnShipmentPanel";

// Pengembalian (retur): the customer asks from the app; the store (or an
// admin) approves or rejects; the customer sends the item back — a Biteship
// "resi retur" issued from the app (drop off at an agent, the cost deducted
// from the refund; ReturnShipment) or their own courier with the resi typed
// in; the store confirms it arrived; the store transfers the money back itself and marks it "Dana Dikembalikan" with the
// transfer details (an admin can too). See api-meshy OrderReturnController.
// A store that disagrees can't reject by itself: it files a banding (appeal)
// and Petope's admin decides — upheld: the store approves; denied: the store
// rejects and the return is cancelled (StoreActions from the API).
//
// DOKU payout isn't available yet, so the refund is settled between the
// customer and the store over chat (the app tells the customer the same); the
// store's balance then gets the refund back (sellerBalance RefundCredit).

/** Waiting for the money to go back to the customer. */
const awaitingRefund = (r: { Status: ReturnStatus; ReturnShippingRequired?: boolean | null }) =>
  r.Status === "ITEM_RECEIVED" || (r.Status === "APPROVED" && !r.ReturnShippingRequired);

function RefundViaChatBanner({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
      <Info className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        <p className="font-bold">Pengembalian dana dilakukan manual melalui chat</p>
        <p>
          Payout DOKU belum tersedia, jadi dana retur tidak dikirim otomatis. Customer wajib menghubungi toko melalui chat untuk
          pengembalian dana. Toko mentransfer dana ke rekening customer dan mengirim bukti transfernya di chat.
          {isAdmin
            ? " Toko menandai \"Dana Dikembalikan\" sendiri; nominalnya otomatis diganti ke saldo hasil jualan toko."
            : " Setelah transfer, tekan \"Dana Dikembalikan\" dan isi keterangan transfernya. Nominal yang Anda transfer otomatis diganti ke saldo hasil jualan (bisa dicairkan)."}
        </p>
        <Link href="/dashboard/chat" className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">
          <MessageCircle className="size-3.5" /> Buka Chat
        </Link>
      </div>
    </div>
  );
}

type ReturnStatus = "REQUESTED" | "APPROVED" | "ITEM_SHIPPED" | "ITEM_RECEIVED" | "REJECTED" | "REFUNDED";

interface RefundBreakdown {
  PaidAmount: number;
  Deductions: { Key?: string; Code?: string; Label: string; Amount: number }[];
  DeductionAmount: number;
  RefundAmount: number;
}

interface OrderReturn {
  Id: string;
  OrderId: string;
  Reason: string;
  Description: string;
  Status: ReturnStatus;
  StatusLabel: string;
  RefundAmount: number | string | null;
  MerchantNote: string | null;
  AdminNote: string | null;
  ProcessedAt: string | null;
  RefundedAt: string | null;
  CreatedAt: string;
  ItemAmount?: number | string | null;
  DeductionAmount?: number | string | null;
  RefundBreakdown?: RefundBreakdown | null;
  ReturnShippingRequired?: boolean | null;
  ReturnCourier?: string | null;
  ReturnTrackingNumber?: string | null;
  ReturnShippedAt?: string | null;
  ItemReceivedAt?: string | null;
  /** Resi retur issued through Biteship (its cost is one of the Deductions). */
  ReturnShipment?: ReturnShipment | null;
  Appeal?: ReturnAppeal | null;
  /** What the store may do with a REQUESTED return (the appeal decides). */
  StoreActions?: { canApprove: boolean; canReject: boolean; canAppeal: boolean };
  CanRefund?: boolean;
  StoreName?: string;
  Order?: { Id: string; OrderNumber: string | null; TotalAmount: number | string | null };
  Customer?: { Id: string; FullName: string | null; Email: string | null; Phone: string | null };
  Images?: { Id: string; FileName: string | null; SortOrder: number }[];
}

/** The store can confirm once the parcel is on its way — also a Biteship resi whose status never came back. */
const canReceive = (r: OrderReturn) => r.Status === "ITEM_SHIPPED" || (r.Status === "APPROVED" && !!r.ReturnShipment);

const STATUS: Record<ReturnStatus, { label: string; tone: "warning" | "success" | "error" | "info" }> = {
  REQUESTED: { label: "Menunggu Persetujuan", tone: "warning" },
  APPROVED: { label: "Disetujui", tone: "info" },
  ITEM_SHIPPED: { label: "Barang Dikirim Balik", tone: "warning" },
  ITEM_RECEIVED: { label: "Barang Diterima · Menunggu Refund", tone: "info" },
  REJECTED: { label: "Ditolak", tone: "error" },
  REFUNDED: { label: "Dana Dikembalikan", tone: "success" },
};

/** Badge text — an approved return still waiting for the parcel back says so, and so does an appeal. */
const statusLabel = (r: OrderReturn) =>
  r.Status === "REQUESTED" && r.Appeal
    ? r.Appeal.Status === "PENDING"
      ? "Banding · Ditinjau Admin"
      : r.Appeal.Status === "UPHELD"
        ? "Banding Ditolak · Setujui Retur"
        : "Banding Diterima · Tolak Retur"
    : r.Status === "APPROVED"
    ? r.ReturnShippingRequired
      ? "Disetujui · Menunggu Barang Dikirim"
      : "Disetujui · Menunggu Refund"
    : (STATUS[r.Status]?.label ?? r.StatusLabel);

type FilterKey = "" | ReturnStatus | "APPEAL";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "", label: "Semua" },
  { key: "REQUESTED", label: "Menunggu Persetujuan" },
  { key: "APPEAL", label: "Banding" },
  { key: "APPROVED", label: "Disetujui" },
  { key: "ITEM_SHIPPED", label: "Barang Dikirim Balik" },
  { key: "ITEM_RECEIVED", label: "Menunggu Refund" },
  { key: "REFUNDED", label: "Dana Dikembalikan" },
  { key: "REJECTED", label: "Ditolak" },
];

const imageUrl = (r: OrderReturn, imageId: string) => `/api/backend/order-returns/${r.Id}/images/${imageId}`;

type Action = { kind: "approve" | "reject" | "refund" | "receive" | "appeal" | "decide"; row: OrderReturn };

export default function ReturnsPage() {
  const { isAdmin, isMerchant } = useAuth();
  const [status, setStatus] = useState<FilterKey>("");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<Period>(ALL_TIME);
  const [action, setAction] = useState<Action | null>(null);

  const list = useSWR(isAdmin || isMerchant ? ["order-returns", status, search, period.from, period.to] : null, () =>
    apiFetch<OrderReturn[]>("order-returns", {
      query: {
        status: status && status !== "APPEAL" ? status : undefined,
        appeal: status === "APPEAL" ? "PENDING" : undefined,
        search: search.trim() || undefined,
        ...periodQuery(period),
      },
    }),
  );

  if (!isAdmin && !isMerchant) {
    return <EmptyState icon={Undo2} title="Tidak ada akses" description="Menu ini untuk seller dan admin." />;
  }

  const rows = list.data?.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-ink">Pengembalian</h1>
          <p className="text-sm text-ink-soft">
            {isAdmin
              ? "Pengajuan pengembalian dari customer. Setelah toko menerima barang retur (atau tidak ada barang yang perlu dikirim balik), toko mentransfer dana ke customer lalu menandai \"Dana Dikembalikan\"."
              : "Pengajuan pengembalian dari customer untuk pesanan tokomu. Setujui, atau ajukan banding ke admin Petope jika tidak setuju (retur hanya bisa ditolak setelah admin menolaknya). Setelah disetujui, customer mengirim balik barang dengan ongkir sendiri (resi retur dari aplikasi — ongkirnya dipotong dari dana retur — atau kurir pilihannya) — tekan \"Barang Diterima\" saat paketnya sampai, transfer dananya ke customer, lalu tekan \"Dana Dikembalikan\"."}
          </p>
        </div>
        {isAdmin && (
          <Link href="/dashboard/return-settings">
            <Button size="sm" variant="outline" type="button">
              <Settings2 className="size-4" /> Pengaturan Retur
            </Button>
          </Link>
        )}
      </div>

      <RefundViaChatBanner isAdmin={isAdmin} />

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Daftar Pengajuan</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
              <Input className="pl-9" placeholder="Cari no. pesanan" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <PeriodFilter value={period} onChange={setPeriod} label="Tanggal pengajuan" />
            <ExportButton
              path="order-returns/export"
              query={{ status: status && status !== "APPEAL" ? status : undefined, search: search.trim() || undefined, ...periodQuery(period) }}
            />
          </div>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Button key={f.key} size="sm" type="button" variant={status === f.key ? "primary" : "outline"} onClick={() => setStatus(f.key)}>
                {f.label}
              </Button>
            ))}
          </div>

          {list.isLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState icon={Undo2} title="Belum ada pengajuan" description="Pengajuan pengembalian dari customer akan muncul di sini." />
          ) : (
            <div className="space-y-3">
              {rows.map((r) => (
                <div key={r.Id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/dashboard/orders/${r.OrderId}`} className="font-bold text-brand-purple hover:underline">
                          {r.Order?.OrderNumber ?? r.OrderId}
                        </Link>
                        <Badge tone={STATUS[r.Status]?.tone ?? "info"}>{statusLabel(r)}</Badge>
                      </div>
                      <p className="text-xs text-ink-soft">
                        Diajukan {formatDateTime(r.CreatedAt)}
                        {r.Customer?.FullName ? ` · ${r.Customer.FullName}` : ""}
                        {r.Customer?.Phone ? ` · ${r.Customer.Phone}` : ""}
                        {isAdmin && r.StoreName ? ` · Toko: ${r.StoreName}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-ink-soft">Dana dikembalikan</p>
                      <p className="font-extrabold text-ink">{formatCurrency(Number(r.RefundAmount ?? 0))}</p>
                      {!r.RefundBreakdown?.Deductions?.length && <p className="text-[11px] text-ink-faint">penuh, termasuk ongkir</p>}
                    </div>
                  </div>

                  <div className="mt-3 rounded-lg bg-surface-muted/60 p-3 text-sm">
                    <p className="font-semibold text-ink">{r.Reason}</p>
                    <p className="mt-0.5 whitespace-pre-line text-ink-soft">{r.Description}</p>
                  </div>

                  {r.Appeal && <ReturnAppealNote appeal={r.Appeal} />}

                  <RefundDetails r={r} />

                  {awaitingRefund(r) && (
                    <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <MessageCircle className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        Menunggu pengembalian dana {formatCurrency(Number(r.RefundAmount ?? 0))} ke {r.Customer?.FullName ?? "customer"}. Toko
                        mentransfer dananya (minta nomor rekening customer lewat{" "}
                        <Link href="/dashboard/chat" className="font-semibold underline underline-offset-2">
                          chat
                        </Link>
                        ), lalu tekan &quot;Dana Dikembalikan&quot; — nominalnya diganti ke saldo toko.
                      </span>
                    </p>
                  )}

                  {r.ReturnShipment && <ReturnShipmentPanel returnId={r.Id} shipment={r.ReturnShipment} />}

                  {r.ReturnTrackingNumber && !r.ReturnShipment && (
                    <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm text-ink">
                      <Truck className="size-4 text-ink-soft" />
                      Dikirim balik lewat <b>{r.ReturnCourier ?? "-"}</b> · resi <b className="font-mono">{r.ReturnTrackingNumber}</b>
                      {r.ReturnShippedAt && <span className="text-xs text-ink-soft">({formatDateTime(r.ReturnShippedAt)})</span>}
                      {r.ItemReceivedAt && <span className="text-xs text-success">· diterima {formatDateTime(r.ItemReceivedAt)}</span>}
                    </p>
                  )}

                  {!!r.Images?.length && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.Images.map((img) => (
                        <a key={img.Id} href={imageUrl(r, img.Id)} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={imageUrl(r, img.Id)} alt={img.FileName ?? "Foto pengembalian"} className="size-20 rounded-lg border border-border object-cover" />
                        </a>
                      ))}
                    </div>
                  )}

                  {(r.MerchantNote || r.AdminNote) && (
                    <div className="mt-3 space-y-0.5 text-xs text-ink-soft">
                      {r.MerchantNote && <p>Catatan toko: {r.MerchantNote}</p>}
                      {r.AdminNote && <p>Catatan admin: {r.AdminNote}</p>}
                      {r.RefundedAt && <p>Dana dikembalikan {formatDateTime(r.RefundedAt)}</p>}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    {r.Status === "REQUESTED" && isAdmin && (
                      <>
                        {r.Appeal?.Status === "PENDING" && (
                          <Button size="sm" type="button" onClick={() => setAction({ kind: "decide", row: r })}>
                            <Scale className="size-4" /> Putuskan Banding
                          </Button>
                        )}
                        <Button size="sm" type="button" variant={r.Appeal?.Status === "PENDING" ? "outline" : "primary"} onClick={() => setAction({ kind: "approve", row: r })}>
                          <CheckCircle2 className="size-4" /> Setujui
                        </Button>
                        <Button size="sm" type="button" variant="outline" onClick={() => setAction({ kind: "reject", row: r })}>
                          <XCircle className="size-4" /> Tolak
                        </Button>
                      </>
                    )}
                    {r.Status === "REQUESTED" && !isAdmin && (
                      <>
                        {r.Appeal?.Status === "PENDING" && <span className="self-center text-xs text-ink-soft">Menunggu keputusan admin Petope…</span>}
                        {(r.StoreActions?.canApprove ?? true) && (
                          <Button size="sm" type="button" onClick={() => setAction({ kind: "approve", row: r })}>
                            <CheckCircle2 className="size-4" /> Setujui
                          </Button>
                        )}
                        {r.StoreActions?.canAppeal && (
                          <Button size="sm" type="button" variant="outline" onClick={() => setAction({ kind: "appeal", row: r })}>
                            <Scale className="size-4" /> Ajukan Banding
                          </Button>
                        )}
                        {r.StoreActions?.canReject && (
                          <Button size="sm" type="button" variant={r.Appeal ? "danger" : "outline"} onClick={() => setAction({ kind: "reject", row: r })}>
                            <XCircle className="size-4" /> {r.Appeal ? "Tolak (Retur Batal)" : "Tolak"}
                          </Button>
                        )}
                      </>
                    )}
                    {canReceive(r) && (
                      <Button size="sm" type="button" onClick={() => setAction({ kind: "receive", row: r })}>
                        <PackageCheck className="size-4" /> Barang Diterima
                      </Button>
                    )}
                    {r.CanRefund && (
                      <Button size="sm" type="button" onClick={() => setAction({ kind: "refund", row: r })}>
                        <Banknote className="size-4" /> Dana Dikembalikan
                      </Button>
                    )}
                    {isAdmin && ["APPROVED", "ITEM_SHIPPED", "ITEM_RECEIVED"].includes(r.Status) && (
                      <Button size="sm" type="button" variant="outline" onClick={() => setAction({ kind: "reject", row: r })}>
                        <XCircle className="size-4" /> Tolak
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {action && <ActionModal action={action} onClose={() => setAction(null)} onDone={() => list.mutate()} />}
    </div>
  );
}

/**
 * The refund when something is cut from it: the resi retur's shipping cost, or
 * — returns asked before the full-refund rule — the old cuts (paid without
 * shipping − cuts). A full refund needs no breakdown.
 */
function RefundDetails({ r }: { r: OrderReturn }) {
  const b = r.RefundBreakdown;
  if (!b || !b.Deductions?.length) return null;
  const legacy = b.Deductions.some((d) => d.Key !== "RETURN_SHIPPING");
  return (
    <div className="mt-3 max-w-md space-y-0.5 text-xs">
      <div className="flex justify-between gap-3">
        <span className="text-ink-soft">{legacy ? "Dibayar customer (tanpa ongkir)" : "Dibayar customer"}</span>
        <span className="font-semibold tabular-nums">{formatCurrency(b.PaidAmount)}</span>
      </div>
      {b.Deductions.map((d) => (
        <div key={d.Key ?? d.Code ?? d.Label} className="flex justify-between gap-3">
          <span className="text-ink-soft">{d.Label}</span>
          <span className="tabular-nums text-error">− {formatCurrency(d.Amount)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-border pt-0.5">
        <span className="font-semibold">Dana dikembalikan</span>
        <span className="font-bold tabular-nums">{formatCurrency(b.RefundAmount)}</span>
      </div>
      {legacy && <p className="text-ink-faint">Pengajuan lama (sebelum aturan dana penuh): ongkir pesanan tidak dikembalikan.</p>}
    </div>
  );
}

const ACTION_TEXT = {
  approve: {
    title: "Setujui Pengembalian",
    button: "Setujui",
    note: "Catatan untuk customer (opsional)",
    placeholder: "Contoh: mohon maaf atas ketidaknyamanannya",
    done: "Pengembalian disetujui.",
    required: false,
  },
  receive: {
    title: "Barang Retur Diterima",
    button: "Barang Diterima",
    note: "Catatan kondisi barang (opsional)",
    placeholder: "Contoh: barang diterima lengkap, kondisi sesuai foto",
    done: "Barang retur ditandai diterima. Transfer dana ke customer, lalu tekan \"Dana Dikembalikan\".",
    required: false,
  },
  reject: {
    title: "Tolak Pengembalian",
    button: "Tolak",
    note: "Alasan penolakan",
    placeholder: "Contoh: foto tidak menunjukkan kerusakan pada barang",
    done: "Pengembalian ditolak",
    required: true,
  },
  appeal: {
    title: "Ajukan Banding ke Admin",
    button: "Kirim Banding",
    note: "Alasan banding (minimal 10 karakter)",
    placeholder: "Contoh: barang dikirim dalam kondisi baik (ada foto packing), kerusakan terjadi karena pemakaian",
    done: "Banding dikirim. Admin Petope akan meninjau dan memutuskannya.",
    required: true,
  },
  decide: {
    title: "Putuskan Banding Toko",
    button: "Simpan Keputusan",
    note: "Alasan keputusan (dikirim ke toko dan customer)",
    placeholder: "Contoh: foto customer jelas menunjukkan cacat produksi",
    done: "Keputusan banding disimpan.",
    required: true,
  },
  refund: {
    title: "Tandai Dana Dikembalikan",
    button: "Simpan",
    note: "Keterangan transfer (bank tujuan dan no. referensi)",
    placeholder: "Contoh: transfer BCA ke a.n. Budi, ref. 1234567",
    done: "Dana pengembalian ditandai sudah dikirim. Nominalnya diganti ke saldo toko.",
    required: true,
  },
} as const;

function ActionModal({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<"UPHOLD" | "DENY" | null>(null);
  const [saving, setSaving] = useState(false);
  const text = ACTION_TEXT[action.kind];
  const r = action.row;
  // The store rejecting after the admin denied the return: the admin's reason is used when left empty.
  const required = text.required && !(action.kind === "reject" && r.Appeal?.Status === "DENIED");
  const minLength = action.kind === "appeal" ? 10 : 5;

  const submit = async () => {
    setSaving(true);
    try {
      const path = action.kind === "decide" ? "appeal/decide" : action.kind;
      const json =
        action.kind === "appeal"
          ? { Reason: note.trim() }
          : action.kind === "decide"
            ? { Decision: decision, Note: note.trim() }
            : { Note: note.trim() || undefined };
      await apiFetch(`order-returns/${r.Id}/${path}`, { method: "POST", json });
      toast.success(text.done);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={text.title}
      description={`${r.Order?.OrderNumber ?? r.OrderId} · ${formatCurrency(Number(r.RefundAmount ?? 0))}`}
      size="sm"
    >
      <div className="space-y-3">
        {action.kind === "approve" && (
          <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-ink-soft">
            {r.ReturnShippingRequired
              ? "Customer akan diminta mengirim balik barang ke alamat tokomu dengan ongkir sendiri. Tekan \"Barang Diterima\" setelah paketnya sampai. Setelah itu toko mentransfer dana ke customer (payout DOKU belum tersedia) dan nominalnya diganti ke saldo toko. Penjualan pesanan ini tidak masuk saldo."
              : "Barang tidak diterima customer, jadi tidak ada yang dikirim balik. Customer akan menghubungi tokomu melalui chat untuk pengembalian dana; toko yang mentransfer (payout DOKU belum tersedia) dan nominalnya diganti ke saldo toko. Penjualan pesanan ini tidak masuk saldo."}
          </p>
        )}
        {action.kind === "appeal" && (
          <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-ink-soft">
            Admin Petope akan meninjau foto dan keterangan customer serta alasan banding Anda. Jika admin menyetujui pengembalian, Anda
            menekan &quot;Setujui&quot;; jika admin menolaknya, Anda menekan &quot;Tolak&quot; dan retur batal. Banding hanya bisa diajukan sekali.
          </p>
        )}
        {action.kind === "decide" && (
          <div className="space-y-2">
            {r.Appeal && <ReturnAppealNote appeal={r.Appeal} />}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={decision === "UPHOLD" ? "primary" : "outline"} onClick={() => setDecision("UPHOLD")}>
                <CheckCircle2 className="size-4" /> Setujui Retur
              </Button>
              <Button type="button" variant={decision === "DENY" ? "danger" : "outline"} onClick={() => setDecision("DENY")}>
                <XCircle className="size-4" /> Tolak Retur
              </Button>
            </div>
            <p className="text-xs text-ink-soft">
              Setujui retur: toko wajib menyetujui pengembalian. Tolak retur: toko menolaknya dan retur batal.
            </p>
          </div>
        )}
        {action.kind === "reject" && r.Appeal?.Status === "DENIED" && (
          <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-ink-soft">
            Admin Petope menolak pengembalian ini. Setelah ditolak, retur batal dan pesanan kembali ke status sebelumnya. Alasan boleh dikosongkan
            (dipakai alasan dari admin).
          </p>
        )}
        {action.kind === "receive" && (
          <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-ink-soft">
            Pastikan paket resi {r.ReturnTrackingNumber ?? r.ReturnShipment?.WaybillId ?? "-"} sudah sampai dan barangnya sesuai. Jika barang tidak sesuai, jangan tekan ini —
            hubungi admin Petope.
          </p>
        )}
        {action.kind === "refund" && (
          <p className="rounded-xl bg-surface-muted/60 p-3 text-sm text-ink-soft">
            Pastikan dana {formatCurrency(Number(r.RefundAmount ?? 0))} sudah ditransfer ke rekening {r.Customer?.FullName ?? "customer"} dan bukti
            transfernya sudah dikirim di chat. Setelah disimpan, nominal ini diganti ke saldo hasil jualan toko. Customer akan diberi tahu dan
            bisa melapor ke admin jika dana belum diterima.
          </p>
        )}
        <div>
          <FieldLabel htmlFor="return-note" required={required}>
            {text.note}
          </FieldLabel>
          <Textarea id="return-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={text.placeholder} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            variant={action.kind === "reject" ? "danger" : "primary"}
            onClick={submit}
            loading={saving}
            disabled={(required && note.trim().length < minLength) || (action.kind === "decide" && !decision)}
          >
            {text.button}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
