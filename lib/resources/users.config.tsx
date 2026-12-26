import Link from "next/link";
import { History } from "lucide-react";
import type { ResourceConfig } from "./types";
import { Badge } from "@/components/ui/Badge";
import { formatCurrency } from "./format";
import { ROLE, ROLE_LABELS, roleLabel } from "@/lib/constants";

export const usersConfig: ResourceConfig = {
  key: "users",
  endpoint: "users",
  title: "Pengguna",
  description: "Kelola akun Super Admin dan Seller (khusus Super Admin).",
  searchPlaceholder: "Cari nama, email, atau telepon...",
  columns: [
    { key: "FullName", label: "Nama", render: (r) => (r.FullName as string) || "-" },
    { key: "Email", label: "Email" },
    {
      key: "Role",
      label: "Role",
      render: (r) => {
        return <Badge tone="brand">{roleLabel(r.Role as { Id?: number; Name?: string } | null | undefined)}</Badge>;
      },
    },
    {
      key: "UserLevel",
      label: "Membership",
      render: (r) => <Badge tone="brand">{(r.UserLevel as string) || "BRONZE"}</Badge>,
    },
    {
      key: "TotalSpent",
      label: "Total Belanja",
      render: (r) => formatCurrency(r.TotalSpent ?? 0),
    },
    {
      key: "IsActive",
      label: "Status",
      render: (r) => <Badge tone={r.IsActive ? "success" : "neutral"}>{r.IsActive ? "Aktif" : "Nonaktif"}</Badge>,
    },
  ],
  deleteDescription:
    "Pengguna yang sudah punya riwayat (pesanan, produk, atau transaksi) akan dinonaktifkan, bukan dihapus, agar riwayatnya tetap utuh. Pengguna tanpa riwayat dihapus permanen.",
  // Audit trail of this user's own self-service profile edits (PUT /auth/me)
  // — who changed name/telepon/WhatsApp, from what to what, and when. Admin-only,
  // matching the backend endpoint (GET /users/:id/profile-logs) it links to.
  rowActions: (r) => (
    <Link
      href={`/dashboard/users/${r.Id}/logs`}
      className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-brand-purple/10 hover:text-brand-purple"
      aria-label="Riwayat Perubahan Profil"
      title="Riwayat Perubahan Profil"
    >
      <History className="size-4" />
    </Link>
  ),
  fields: [
    { name: "FullName", label: "Nama Lengkap", type: "text", required: true },
    { name: "Email", label: "Email", type: "text", required: true, placeholder: "nama@email.com" },
    {
      name: "Password",
      label: "Password",
      type: "password",
      placeholder: "Wajib diisi saat membuat pengguna baru",
      helpText: "Kosongkan saat mengubah data jika tidak ingin mengganti password.",
    },
    { name: "Phone", label: "No. Telepon", type: "text" },
    {
      name: "RoleId",
      label: "Role",
      type: "select",
      required: true,
      options: [
        { value: ROLE.SUPER_ADMIN, label: ROLE_LABELS[ROLE.SUPER_ADMIN] },
        { value: ROLE.MERCHANT, label: ROLE_LABELS[ROLE.MERCHANT] },
        { value: ROLE.CUSTOMER, label: ROLE_LABELS[ROLE.CUSTOMER] },
      ],
    },
    { name: "CompanyId", label: "Perusahaan", type: "select", optionsEndpoint: "companies", optionLabelKey: "Name" },
    { name: "BranchId", label: "Cabang", type: "select", optionsEndpoint: "branches", optionLabelKey: "Name" },
    { name: "IsActive", label: "Aktif", type: "boolean", defaultValue: true },
  ],
};
