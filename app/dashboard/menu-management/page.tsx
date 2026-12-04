"use client";

import { useState } from "react";
import { toast } from "sonner";
import { LayoutList, Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { apiFetch, ApiError } from "@/lib/api-client";
import { NAV_SECTIONS } from "@/lib/nav-config";
import { isSellerConfigurable, MENU_ACCESS_KEY, sellerCanSee, useMenuAccess, type MenuAccess } from "@/lib/menu-access";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner, Spinner } from "@/components/ui/Spinner";

/**
 * Admin › Manajemen Menu: which dashboard menus the sellers see. A menu that
 * is unticked disappears from the sellers' sidebar and its pages show
 * "Menu tidak tersedia", even when opened by URL. Admin menus marked
 * sellerShareable (e.g. Setting Slicer) can be shown to sellers read-only.
 */
export default function MenuManagementPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { data: access, isLoading, mutate } = useMenuAccess(isAdmin);
  const [draft, setDraft] = useState<MenuAccess | null>(null);
  const [saving, setSaving] = useState(false);

  if (authLoading) return <FullPageSpinner />;
  if (!isAdmin) {
    return <EmptyState icon={ShieldAlert} title="Akses terbatas" description="Halaman ini hanya bisa diakses oleh Super Admin." />;
  }

  const current = draft ?? access ?? {};
  const sections = NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter(isSellerConfigurable) })).filter((s) => s.items.length);
  const toggle = (href: string, value: boolean) => setDraft({ ...current, [href]: value });
  const dirty = draft !== null;

  const save = async () => {
    // Store every configurable menu explicitly, so a later default change in the code doesn't flip them.
    const payload: MenuAccess = {};
    for (const s of sections) for (const item of s.items) if (!item.sellerLocked) payload[item.href] = sellerCanSee(item, current);
    setSaving(true);
    try {
      const res = await apiFetch<MenuAccess>(MENU_ACCESS_KEY, { method: "PUT", json: payload });
      toast.success(res.message || "Akses menu seller disimpan.");
      await mutate(res.data ?? payload, { revalidate: false });
      setDraft(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan akses menu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-ink">Manajemen Menu</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Atur menu yang <b>terlihat oleh seller</b>. Menu yang tidak dicentang hilang dari sidebar seller dan halamannya tidak bisa dibuka,
          termasuk lewat URL langsung. Menu admin yang bisa dibagikan (mis. Setting Slicer) tampil ke seller dalam mode hanya-lihat.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LayoutList className="size-4" /> Menu Seller
          </CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-5">
          {isLoading && !access ? (
            <div className="flex justify-center py-6">
              <Spinner className="size-6" />
            </div>
          ) : (
            <>
              {sections.map((section) => (
                <div key={section.title}>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-faint">{section.title}</p>
                  <div className="flex flex-col divide-y divide-border rounded-xl border border-border">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const checked = sellerCanSee(item, current);
                      return (
                        <label
                          key={item.href}
                          className={`flex items-center gap-3 px-3.5 py-2.5 ${item.sellerLocked ? "cursor-not-allowed" : "cursor-pointer hover:bg-surface-muted/60"}`}
                        >
                          <Checkbox checked={checked} disabled={item.sellerLocked} onChange={(e) => toggle(item.href, e.target.checked)} />
                          <Icon className="size-4 shrink-0 text-ink-soft" />
                          <span className="flex min-w-0 flex-col">
                            <span className="text-sm font-semibold text-ink">{item.label}</span>
                            <span className="truncate font-mono text-[11px] text-ink-faint">{item.href}</span>
                          </span>
                          <span className="ml-auto shrink-0">
                            {item.sellerLocked ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-faint">
                                <Lock className="size-3" /> Selalu tampil
                              </span>
                            ) : item.sellerShareable ? (
                              <span className="rounded-full bg-brand-purple/10 px-2 py-0.5 text-[11px] font-semibold text-brand-purple">Menu admin · hanya lihat</span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <Button loading={saving} disabled={!dirty} onClick={save}>
                  Simpan
                </Button>
                {dirty && (
                  <Button variant="outline" onClick={() => setDraft(null)}>
                    Batal
                  </Button>
                )}
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
