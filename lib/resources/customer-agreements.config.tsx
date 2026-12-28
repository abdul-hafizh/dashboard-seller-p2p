import type { ResourceConfig } from "./types";
import { Badge } from "@/components/ui/Badge";

/** Admin › Persetujuan Customer: the sections a customer must read and agree to before entering the app. */
export const customerAgreementsConfig: ResourceConfig = {
  key: "customer-agreements",
  endpoint: "customer-agreements",
  title: "Isi Persetujuan",
  formTitle: "Persetujuan Customer",
  description:
    "Tampil di aplikasi setelah customer login, daftar, atau masuk dengan Google — sebelum masuk beranda. Customer wajib menggulir sampai bawah lalu mencentang persetujuan; tanpa itu tidak bisa masuk. Semua bagian yang aktif ditampilkan berurutan. Setiap perubahan isi (ubah, tambah, hapus, nonaktifkan) membuat semua customer diminta menyetujui ulang. Khusus customer, tidak untuk seller.",
  searchPlaceholder: "Cari judul atau isi...",
  columns: [
    { key: "Title", label: "Judul", render: (r) => <span className="font-semibold text-ink">{String(r.Title ?? "-")}</span> },
    {
      key: "Content",
      label: "Isi",
      render: (r) => <p className="line-clamp-2 max-w-md whitespace-pre-line text-xs text-ink-soft">{String(r.Content ?? "")}</p>,
    },
    { key: "SortOrder", label: "Urutan" },
    {
      key: "IsActive",
      label: "Status",
      render: (r) => <Badge tone={r.IsActive ? "success" : "neutral"}>{r.IsActive ? "Aktif" : "Nonaktif"}</Badge>,
    },
  ],
  fields: [
    { name: "Title", label: "Judul", type: "text", required: true, placeholder: "Syarat & Ketentuan Layanan" },
    {
      name: "Content",
      label: "Isi Persetujuan",
      type: "textarea",
      required: true,
      placeholder: "Dengan menggunakan aplikasi Petope, kamu menyetujui...",
      helpText: "Baris baru (Enter) ikut tampil sebagai baris baru. Mengubah isi membuat semua customer diminta menyetujui ulang.",
    },
    { name: "SortOrder", label: "Urutan", type: "number", defaultValue: 0, helpText: "Angka kecil tampil lebih dulu." },
    { name: "IsActive", label: "Aktif", type: "boolean", defaultValue: true },
  ],
};
