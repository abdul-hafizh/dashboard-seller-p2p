import { Select } from "@/components/ui/Select";

/** Aktif / Nonaktif / Semua — "" = semua. */
export type ActiveValue = "true" | "false" | "";

/** The value as a list query param (?isActive=), none for "Semua". */
export const activeQuery = (value: ActiveValue) => (value ? { isActive: value } : {});

export function ActiveFilter({ value, onChange }: { value: ActiveValue; onChange: (value: ActiveValue) => void }) {
  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value as ActiveValue)}
      className="w-36"
      aria-label="Filter status akun"
    >
      <option value="true">Aktif</option>
      <option value="false">Nonaktif</option>
      <option value="">Semua status</option>
    </Select>
  );
}
