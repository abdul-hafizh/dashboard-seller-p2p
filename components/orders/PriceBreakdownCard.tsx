import { Receipt } from "lucide-react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/resources/format";

export interface OrderMoney {
  SubtotalAmount?: number | null;
  DiscountAmount?: number | null;
  /** "Diskon Membership Gold (10%)" — on the 3D products only. */
  DiscountLabel?: string | null;
  /** Part of the order (jasa edit, a ready-made product) is left out of the discount. */
  DiscountPartial?: boolean;
  TaxAmount?: number | null;
  /** Biaya jasa aplikasi — paid by the customer to Petope, once per payment; not the seller's. */
  AppFeeAmount?: number | null;
  TotalAmount?: number | null;
  SellerFeeAmount?: number | null;
  MerchantServiceFeePercent?: number | null;
  MerchantServiceFeeAmount?: number | null;
  MerchantTaxAmount?: number | null;
  /** Promo diskon dari pusat — paid by Petope, not taken from the seller. */
  PlatformDiscountAmount?: number | null;
  /** Packing the customer picked at checkout — the seller's in full, charged on top of TotalAmount. */
  PackingName?: string | null;
  PackingFeeAmount?: number | null;
  /** Service charge the customer pays the seller (% of price after discount) and its PPN — in TotalAmount; the seller's. */
  ServiceChargePercent?: number | string | null;
  ServiceChargeAmount?: number | null;
  ServiceChargeTaxAmount?: number | null;
}

const n = (v: number | null | undefined) => Number(v) || 0;

function Row({ label, value, tone, bold }: { label: string; value: string; tone?: "minus" | "plus"; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${bold ? "border-t border-border pt-2 font-bold text-ink" : "text-ink-soft"}`}>
      <dt>{label}</dt>
      <dd className={tone === "minus" ? "text-error" : bold ? "text-ink" : "text-ink"}>{value}</dd>
    </div>
  );
}

/**
 * What the customer paid and what the seller keeps for one order (same rules
 * as the backend's utils/sellerBalance.js): seller's share = price after the
 * tier discount − fee transaksi − admin fee + the packing fee + the service charge (PPN included); on older orders (no admin-fee
 * snapshot) the customer's PPN went to the seller too.
 */
export function PriceBreakdownCard({ order, shippingCost }: { order: OrderMoney; shippingCost: number }) {
  const subtotal = n(order.SubtotalAmount);
  const discount = n(order.DiscountAmount);
  const base = Math.max(0, subtotal - discount);
  const tax = n(order.TaxAmount);
  const sellerFee = n(order.SellerFeeAmount);
  const adminFee = n(order.MerchantServiceFeeAmount);
  const merchantTax = n(order.MerchantTaxAmount);
  const legacyTax = order.MerchantServiceFeePercent == null ? tax : 0;
  const packing = n(order.PackingFeeAmount);
  const packingLabel = order.PackingName ? `Packing: ${order.PackingName}` : "Biaya packing";
  const promo = n(order.PlatformDiscountAmount);
  const appFee = n(order.AppFeeAmount);
  const serviceCharge = n(order.ServiceChargeAmount);
  const serviceChargeTax = n(order.ServiceChargeTaxAmount);
  const serviceChargePercent = Number(order.ServiceChargePercent) || 0;
  const serviceChargeLabel = `Service charge${serviceChargePercent > 0 ? ` (${String(serviceChargePercent).replace(".", ",")}%)` : ""}`;
  const sellerNet = base + legacyTax - sellerFee - adminFee - merchantTax + packing + serviceCharge + serviceChargeTax;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Receipt className="size-4" /> Rincian Harga
        </CardTitle>
      </CardHeader>
      <CardBody className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">Dibayar customer</p>
          <dl className="space-y-1.5 text-sm">
            <Row label="Subtotal produk" value={formatCurrency(subtotal)} />
            {discount > 0 && (
              <Row label={order.DiscountLabel || "Diskon membership"} value={`− ${formatCurrency(discount)}`} tone="minus" />
            )}
            {tax > 0 && <Row label="PPN" value={formatCurrency(tax)} />}
            {serviceCharge > 0 && (
              <Row label={serviceChargeLabel} value={formatCurrency(serviceCharge)} />
            )}
            {serviceChargeTax > 0 && <Row label="PPN service charge" value={formatCurrency(serviceChargeTax)} />}
            {appFee > 0 && <Row label="Biaya jasa aplikasi (Petope)" value={formatCurrency(appFee)} />}
            <Row label="Ongkir" value={formatCurrency(shippingCost)} />
            {packing > 0 && <Row label={packingLabel} value={formatCurrency(packing)} />}
            {promo > 0 && <Row label="Promo Petope (ditanggung pusat)" value={`− ${formatCurrency(promo)}`} tone="minus" />}
            <Row label="Total dibayar" value={formatCurrency(n(order.TotalAmount) + shippingCost + packing - promo)} bold />
          </dl>
          {order.DiscountPartial && (
            <p className="mt-2 text-[11px] text-ink-faint">
              Diskon membership hanya untuk produk 3D (via prompt dan siap print), tidak termasuk jasa dan produk jadi.
            </p>
          )}
          {promo > 0 && (
            <p className="mt-2 text-[11px] text-ink-faint">Promo dibayar oleh Petope pusat — tidak mengurangi hak seller.</p>
          )}
          {appFee > 0 && <p className="mt-2 text-[11px] text-ink-faint">Biaya jasa aplikasi masuk ke Petope — bukan bagian hak seller.</p>}
          {serviceCharge > 0 && <p className="mt-2 text-[11px] text-ink-faint">Service charge (dan PPN-nya) masuk ke hak seller.</p>}
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-faint">Hak seller</p>
          <dl className="space-y-1.5 text-sm">
            <Row label="Harga setelah diskon" value={formatCurrency(base)} />
            {legacyTax > 0 && <Row label="PPN (pesanan lama)" value={formatCurrency(legacyTax)} />}
            <Row label="Fee transaksi" value={`− ${formatCurrency(sellerFee)}`} tone="minus" />
            <Row label="Admin fee" value={`− ${formatCurrency(adminFee)}`} tone="minus" />
            {merchantTax > 0 && <Row label="PPN seller" value={`− ${formatCurrency(merchantTax)}`} tone="minus" />}
            {packing > 0 && <Row label={packingLabel} value={`+ ${formatCurrency(packing)}`} />}
            {serviceCharge > 0 && <Row label={serviceChargeLabel} value={`+ ${formatCurrency(serviceCharge)}`} />}
            {serviceChargeTax > 0 && <Row label="PPN service charge" value={`+ ${formatCurrency(serviceChargeTax)}`} />}
            <Row label="Total hak seller" value={formatCurrency(sellerNet)} bold />
          </dl>
          <p className="mt-2 text-[11px] text-ink-faint">Ongkir diteruskan ke kurir (Biteship), bukan bagian hak seller.</p>
        </div>
      </CardBody>
    </Card>
  );
}
