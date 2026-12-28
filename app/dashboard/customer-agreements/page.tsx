"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { FileCheck2, Search, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { ResourceTable } from "@/components/crud/ResourceTable";
import { customerAgreementsConfig } from "@/lib/resources/customer-agreements.config";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";
import { formatDateTime } from "@/lib/resources/format";
import { ALL_TIME, PeriodFilter, periodQuery, type Period } from "@/components/ui/PeriodFilter";
import { ExportButton } from "@/components/ui/ExportButton";

// Persetujuan Customer: the admin writes the sections (tab 1); the app makes
// every customer scroll to the end and tick "Saya setuju" before entering, and
// each agreement is stored with the exact text, time, IP and device (tab 2) as
// proof. See api-meshy CustomerAgreementController.

interface Acceptance {
  Id: string;
  UserId: string;
  CustomerName: string | null;
  CustomerEmail: string | null;
  AgreementHash: string;
  Titles: string | null;
  Platform: string | null;
  AppVersion: string | null;
  IpAddress: string | null;
  UserAgent: string | null;
  AcceptedAt: string;
  IsCurrent: boolean;
}

interface AcceptanceDetail extends Acceptance {
  Sections: { Id: string; Title: string; Content: string; UpdatedAt?: string }[];
}

type Tab = "content" | "log";

export default function CustomerAgreementsPage() {
  const { isAdmin, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("content");

  if (loading) return <FullPageSpinner />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya bisa diakses oleh Super Admin." />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Persetujuan Customer</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Persetujuan yang wajib dibaca sampai bawah dan dicentang customer di aplikasi sebelum masuk beranda (setelah login, daftar,
          atau masuk dengan Google). Setiap persetujuan disimpan beserta salinan isi yang disetujui sebagai bukti.
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant={tab === "content" ? "primary" : "outline"} onClick={() => setTab("content")}>
          Isi Persetujuan
        </Button>
        <Button size="sm" variant={tab === "log" ? "primary" : "outline"} onClick={() => setTab("log")}>
          Riwayat Persetujuan
        </Button>
      </div>
      {tab === "content" ? <ResourceTable config={customerAgreementsConfig} /> : <AcceptanceLog />}
    </div>
  );
}

function AcceptanceLog() {
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<Period>(ALL_TIME);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = { search: search.trim() || undefined, ...periodQuery(period) };

  const list = useSWR(["customer-agreements/acceptances", search, period.from, period.to, page], () =>
    apiFetch<Acceptance[]>("customer-agreements/acceptances", { query: { ...query, page, limit: 20 } }),
  );
  const rows = list.data?.data ?? [];
  const pg = list.data?.pagination;

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Riwayat Persetujuan</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
            <Input
              className="pl-9"
              placeholder="Cari nama atau email"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <PeriodFilter
            value={period}
            onChange={(p) => {
              setPeriod(p);
              setPage(1);
            }}
            label="Tanggal setuju"
          />
          <ExportButton path="customer-agreements/acceptances/export" query={query} />
        </div>
      </CardHeader>
      <CardBody>
        {list.isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : list.error ? (
          <EmptyState icon={FileCheck2} title="Gagal memuat" description={list.error instanceof ApiError ? list.error.message : "Coba lagi."} />
        ) : rows.length === 0 ? (
          <EmptyState icon={FileCheck2} title="Belum ada persetujuan" description="Persetujuan customer dari aplikasi akan muncul di sini." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wide text-ink-soft">
                    <th className="whitespace-nowrap px-4 py-3">Waktu Setuju</th>
                    <th className="whitespace-nowrap px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Persetujuan</th>
                    <th className="whitespace-nowrap px-4 py-3">Versi</th>
                    <th className="whitespace-nowrap px-4 py-3">Perangkat</th>
                    <th className="whitespace-nowrap px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.Id} className="border-b border-border align-top last:border-0 hover:bg-surface-muted/40">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-ink">{formatDateTime(r.AcceptedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-semibold text-ink">{r.CustomerName || "-"}</p>
                        <p className="text-xs text-ink-faint">{r.CustomerEmail || ""}</p>
                      </td>
                      <td className="min-w-48 px-4 py-3 text-xs text-ink-soft">{r.Titles || "-"}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge tone={r.IsCurrent ? "success" : "neutral"}>{r.IsCurrent ? "Berlaku" : "Versi lama"}</Badge>
                        <p className="mt-1 font-mono text-[11px] text-ink-faint">{r.AgreementHash.slice(0, 12)}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-soft">
                        {[r.Platform, r.AppVersion && `v${r.AppVersion}`].filter(Boolean).join(" · ") || "-"}
                        {r.IpAddress && <p className="text-[11px] text-ink-faint">IP {r.IpAddress}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setOpenId(r.Id)}>
                          Lihat Isi
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pg && pg.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-2 text-xs text-ink-soft">
                <span>
                  Halaman {pg.currentPage} dari {pg.totalPages} · {pg.totalItems} data
                </span>
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Sebelumnya
                </Button>
                <Button size="sm" variant="outline" disabled={page >= pg.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Berikutnya
                </Button>
              </div>
            )}
          </>
        )}
      </CardBody>
      {openId && <AcceptanceModal id={openId} onClose={() => setOpenId(null)} />}
    </Card>
  );
}

/** The exact text the customer agreed to, with when and from where. */
function AcceptanceModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, isLoading, error } = useSWR(["customer-agreements/acceptances", id], () =>
    apiFetch<AcceptanceDetail>(`customer-agreements/acceptances/${id}`),
  );
  if (error) toast.error(error instanceof ApiError ? error.message : "Gagal memuat persetujuan.");
  const d = data?.data;
  return (
    <Modal open onClose={onClose} title="Bukti Persetujuan" description={d ? `${d.CustomerName ?? "-"} · ${formatDateTime(d.AcceptedAt)}` : undefined} size="lg">
      {isLoading || !d ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-surface-muted/60 p-3 text-xs">
            <dt className="text-ink-soft">Customer</dt>
            <dd className="text-ink">
              {d.CustomerName ?? "-"} {d.CustomerEmail ? `(${d.CustomerEmail})` : ""}
            </dd>
            <dt className="text-ink-soft">Waktu setuju</dt>
            <dd className="text-ink">{formatDateTime(d.AcceptedAt)}</dd>
            <dt className="text-ink-soft">Versi (hash)</dt>
            <dd className="break-all font-mono text-ink">{d.AgreementHash}</dd>
            <dt className="text-ink-soft">Perangkat</dt>
            <dd className="text-ink">{[d.Platform, d.AppVersion && `v${d.AppVersion}`].filter(Boolean).join(" · ") || "-"}</dd>
            <dt className="text-ink-soft">IP</dt>
            <dd className="text-ink">{d.IpAddress || "-"}</dd>
            <dt className="text-ink-soft">User agent</dt>
            <dd className="break-all text-ink">{d.UserAgent || "-"}</dd>
          </dl>
          <p className="text-xs text-ink-soft">Customer menggulir sampai akhir lalu mencentang persetujuan atas isi berikut:</p>
          <div className="max-h-[50vh] space-y-4 overflow-y-auto rounded-lg border border-border p-4">
            {d.Sections.map((s) => (
              <div key={s.Id}>
                <p className="font-bold text-ink">{s.Title}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{s.Content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
