"use client";

import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { ResourceTable } from "@/components/crud/ResourceTable";
import { usersConfig } from "@/lib/resources/users.config";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner } from "@/components/ui/Spinner";
import { ActiveFilter, activeQuery, type ActiveValue } from "@/components/ui/ActiveFilter";
import { Select } from "@/components/ui/Select";
import { ROLE, ROLE_LABELS } from "@/lib/constants";

const ROLE_OPTIONS = [ROLE.SUPER_ADMIN, ROLE.MERCHANT, ROLE.CUSTOMER];

export default function UsersPage() {
  const { isAdmin, loading } = useAuth();
  // Deactivated accounts (deleted users with history) are hidden unless asked for.
  const [active, setActive] = useState<ActiveValue>("true");
  const [roleId, setRoleId] = useState("");

  if (loading) return <FullPageSpinner />;

  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Akses terbatas"
        description="Halaman ini hanya bisa diakses oleh Super Admin."
      />
    );
  }

  return (
    <ResourceTable
      config={usersConfig}
      toolbarExtra={
        <>
          <Select value={roleId} onChange={(e) => setRoleId(e.target.value)} className="w-40" aria-label="Filter role">
            <option value="">Semua role</option>
            {ROLE_OPTIONS.map((id) => (
              <option key={id} value={id}>
                {ROLE_LABELS[id]}
              </option>
            ))}
          </Select>
          <ActiveFilter value={active} onChange={setActive} />
        </>
      }
      extraQuery={{ ...activeQuery(active), ...(roleId ? { roleId } : {}) }}
    />
  );
}
