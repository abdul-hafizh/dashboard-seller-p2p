import {
  LayoutDashboard,
  Award,
  Tags,
  Cpu,
  Printer,
  Globe,
  Map,
  MapPin,
  CreditCard,
  Truck,
  ListChecks,
  Package,
  ShoppingCart,
  Users,
  Store,
  MessageCircle,
  ListOrdered,
  UserCog,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  FilePlus2,
  Percent,
  BarChart3,
  Banknote,
  Contact,
  Megaphone,
  CalendarCheck2,
  ScrollText,
  FileCheck2,
  Tag,
  Undo2,
  Star,
  Hourglass,
  Ban,
  TimerOff,
  PencilRuler,
  LayoutList,
  PackageOpen,
  type LucideIcon,
} from "lucide-react";
import { ROLE } from "./constants";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Omit to allow both Super Admin and Merchant. */
  roles?: number[];
  /** Other pages that count as this menu (e.g. a second tab). */
  alsoActiveOn?: string[];
  /**
   * Manajemen Menu: an admin menu the super admin can also show to sellers
   * (the page then has a read-only seller view). Off for sellers by default.
   */
  sellerShareable?: boolean;
  /** Manajemen Menu: always shown to sellers, cannot be turned off. */
  sellerLocked?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Utama",
    items: [{ href: "/dashboard", label: "Ringkasan", icon: LayoutDashboard, sellerLocked: true }],
  },
  {
    title: "Bisnis",
    items: [
      { href: "/dashboard/products", label: "Produk", icon: Package },
      { href: "/dashboard/orders", label: "Pesanan", icon: ShoppingCart },
      // Merchant: own store · Super Admin: every store (+ marks the refund).
      { href: "/dashboard/returns", label: "Pengembalian", icon: Undo2 },
      // Paid orders cancelled (batal otomatis / by the store / admin) and the 100% refund owed.
      { href: "/dashboard/order-refunds", label: "Pembatalan & Refund", icon: Ban },
      // Laporan = two tabs: Rekap Keuangan (/finance) and Detail Penjualan (/sales).
      // Merchant: own store · Super Admin: Petope + every seller (scoped server-side).
      { href: "/dashboard/finance", label: "Laporan", icon: BarChart3, alsoActiveOn: ["/dashboard/sales"] },
      { href: "/dashboard/customers", label: "Customer", icon: Contact, roles: [ROLE.SUPER_ADMIN] },
      // Promo ads shown as a pop-up on the app's home screen.
      { href: "/dashboard/promotions", label: "Promosi", icon: Megaphone, roles: [ROLE.SUPER_ADMIN] },
      // Merchant: own balance + withdrawals · Super Admin: process them.
      { href: "/dashboard/payouts", label: "Pencairan Dana", icon: Banknote },
      { href: "/dashboard/shipping-ledger", label: "Keuangan Ongkir", icon: Truck, roles: [ROLE.SUPER_ADMIN] },
      // Meshy credit balance + every 3D generation.
      { href: "/dashboard/meshy", label: "Aktivitas Meshy AI", icon: Sparkles, roles: [ROLE.SUPER_ADMIN] },
      {
        href: "/dashboard/custom-orders",
        label: "Pesanan Custom",
        icon: FilePlus2,
        roles: [ROLE.MERCHANT],
      },
      { href: "/dashboard/chat", label: "Pesan", icon: MessageCircle, roles: [ROLE.MERCHANT] },
      { href: "/dashboard/print-queue", label: "Antrian Cetak", icon: ListOrdered, roles: [ROLE.MERCHANT] },
      // Hidden for now: the page lives in app/dashboard/_canva (the "_" prefix keeps
      // Next.js from routing it) — rename the folder back to restore /dashboard/canva.
      // { href: "/dashboard/canva", label: "Canva", icon: Palette, roles: [ROLE.MERCHANT] },
    ],
  },
  {
    title: "Data Master",
    items: [
      // Materials & Printers are merchant-owned data (scoped server-side to
      // the merchant's own MerchantId/Branch) — both roles see them.
      { href: "/dashboard/printers", label: "Printer", icon: Printer },
      { href: "/dashboard/user-tiers", label: "Master Membership", icon: Award, roles: [ROLE.SUPER_ADMIN] },
      // Everything below is global reference data the backend now
      // restricts to Super Admin for create/update/delete.
      { href: "/dashboard/product-categories", label: "Kategori Produk", icon: Tags, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/printer-types", label: "Merk", icon: Cpu, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/payment-methods", label: "Metode Pembayaran", icon: CreditCard, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/shipping-methods", label: "Kurir & Layanan", icon: Truck, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/order-statuses", label: "Status Pesanan", icon: ListChecks, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/terms-conditions", label: "Syarat & Ketentuan", icon: ScrollText, roles: [ROLE.SUPER_ADMIN] },
      // What a customer must read and agree to before entering the app, and who agreed to what.
      { href: "/dashboard/customer-agreements", label: "Persetujuan Customer", icon: FileCheck2, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/store-labels", label: "Label Alamat Toko", icon: Tag, roles: [ROLE.SUPER_ADMIN] },
    ],
  },
  {
    title: "Organisasi & Wilayah",
    items: [
      // Hidden for now: Company is a legacy org entity not used by the P2P seller flow.
      // { href: "/dashboard/companies", label: "Perusahaan", icon: Building2, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/countries", label: "Negara", icon: Globe, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/provinces", label: "Provinsi", icon: Map, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/cities", label: "Kota", icon: MapPin, roles: [ROLE.SUPER_ADMIN] },
    ],
  },
  {
    title: "Akun",
    items: [
      { href: "/dashboard/settings/profile", label: "Profil Saya", icon: UserCog, sellerLocked: true },
    ],
  },
  {
    title: "Administrasi",
    items: [
      { href: "/dashboard/users", label: "Pengguna", icon: Users, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/merchants", label: "Seller", icon: Store, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/price-master", label: "Master Harga", icon: Tags, roles: [ROLE.SUPER_ADMIN] },
      // Accounting item codes the master harga's cells point at (and its material columns come from).
      { href: "/dashboard/item-codes", label: "Master Item Code", icon: ListOrdered, roles: [ROLE.SUPER_ADMIN] },
      // Slicer profiles the weight estimate assumes (infill, support, printer, material).
      // Each seller manages its own profiles (and sees the admin's); the admin sees and edits all.
      { href: "/dashboard/slicer-settings", label: "Setting Slicer", icon: SlidersHorizontal, roles: [ROLE.SUPER_ADMIN, ROLE.MERCHANT] },
      { href: "/dashboard/tax-fee-settings", label: "Pajak & Biaya Layanan", icon: Percent, roles: [ROLE.SUPER_ADMIN] },
      // Shipped orders the customer never confirmed complete themselves after N days.
      // Which kategori + colour type require the customer to tick jasa edit.
      { href: "/dashboard/edit-service-rules", label: "Aturan Jasa Edit", icon: PencilRuler, roles: [ROLE.SUPER_ADMIN] },
      // Packings the customer picks at checkout, priced per range of package weight (the fee goes to the seller).
      { href: "/dashboard/packing-fees", label: "Master Biaya Packing", icon: PackageOpen, roles: [ROLE.SUPER_ADMIN] },
      // Sellers are reminded on Telegram to ship a paid order within N days.
      { href: "/dashboard/order-ship-deadline", label: "Batas Kirim Seller", icon: Hourglass, roles: [ROLE.SUPER_ADMIN] },
      // Paid orders whose shipping the seller never arranged are cancelled, money back 100%.
      { href: "/dashboard/order-auto-cancel", label: "Batal Otomatis", icon: TimerOff, roles: [ROLE.SUPER_ADMIN] },
      // What is cut from a return refund, and the return time limits.
      { href: "/dashboard/return-settings", label: "Pengaturan Retur", icon: Undo2, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/order-auto-complete", label: "Selesai Otomatis", icon: CalendarCheck2, roles: [ROLE.SUPER_ADMIN] },
      // Orders the customer never rated get the default rating after a set duration.
      { href: "/dashboard/order-auto-rating", label: "Rating Otomatis", icon: Star, roles: [ROLE.SUPER_ADMIN] },
      { href: "/dashboard/system-settings", label: "Pengaturan Sistem", icon: Settings2, roles: [ROLE.SUPER_ADMIN] },
      // Which menus the sellers see (and may open).
      { href: "/dashboard/menu-management", label: "Manajemen Menu", icon: LayoutList, roles: [ROLE.SUPER_ADMIN] },
    ],
  },
];
