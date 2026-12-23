"use client";

import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { ResourceTable } from "@/components/crud/ResourceTable";
import { usersConfig } from "@/lib/resources/users.config";
import { EmptyState } from "@/components/ui/EmptyState";
import { FullPageSpinner } from "@/components/ui/Spinner";
import { ActiveFilter, activeQuery, type ActiveValue } from "@/components/ui/ActiveFilter";

export default function UsersPage() {
  const { isAdmin, loading } = useAuth();
  // Deactivated accounts (deleted users with history) are hidden unless asked for.
  const [active, setActive] = useState<ActiveValue>("true");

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
      toolbarExtra={<ActiveFilter value={active} onChange={setActive} />}
      extraQuery={activeQuery(active)}
    />
  );
}
