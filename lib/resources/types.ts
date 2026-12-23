import type { ReactNode } from "react";

export type FieldType =
  | "text"
  | "password"
  | "number"
  | "textarea"
  | "boolean"
  | "select"
  | "multiselect"
  | "time"
  | "datetime"
  | "image"
  /** Several photos (array of upload paths), each croppable; the first is the main one. Initial value via initialFromRow. */
  | "images"
  /** One product video, uploaded in chunks (components/products/ProductVideoField). Value = its upload path. */
  | "video"
  /** Map pin for an address form — sets the form's Latitude/Longitude and fills its region pickers; not sent itself. */
  | "location"
  /** Varian produk: rows of name / weight / stock / photo (components/products/ProductVariantsField). Initial value = row[name]. */
  | "variants";

export interface SelectOption {
  value: string | number;
  label: string;
}

export interface FieldConfig {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  /** Static options for a select field. */
  options?: SelectOption[];
  /** Resource endpoint to fetch dynamic select options from (e.g. "branches" for a BranchId FK). */
  optionsEndpoint?: string;
  optionValueKey?: string;
  optionLabelKey?: string;
  /** Name of another field in this same form whose value scopes this
   * select's options (e.g. ProvinceId depends on CountryId). The query
   * param sent to optionsEndpoint is the parent field name with its first
   * letter lowercased (CountryId -> countryId), matching every cascading
   * region endpoint's existing `?countryId=`/`?provinceId=` filter. The
   * select is disabled and empty until the parent has a value, and clears
   * itself once the parent's options load without its current value. */
  dependsOn?: string;
  /** For a multiselect field: derives the initially-checked option values from the row being edited. */
  initialFromRow?: (row: Record<string, unknown>) => string[];
  /** Overrides optionLabelKey when a single field isn't enough (e.g. combining Brand + Model). */
  optionLabel?: (row: Record<string, unknown>) => string;
  defaultValue?: string | number | boolean;
  /** Backing DB column is an INTEGER (0/1), not a real BIT/BOOLEAN — send 1/0 instead of true/false. */
  intBoolean?: boolean;
  /** Preview shape of an image field — "portrait" (9:16) for e.g. a full-screen promo ad. Square by default. */
  imageAspect?: "square" | "portrait";
  /** Most photos an "images" field takes (default 8). */
  maxImages?: number;
  /** Rendered under the field and updated as the user types — gets the form's current values. */
  liveHint?: (values: Record<string, unknown>) => ReactNode;
  /** Hides the field while this returns true (its value is still sent). */
  hiddenWhen?: (values: Record<string, unknown>) => boolean;
}

export interface ColumnConfig<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  className?: string;
}

export interface ResourceConfig<T = Record<string, unknown>> {
  key: string;
  /** Express API endpoint, relative, e.g. "materials". */
  endpoint: string;
  title: string;
  /** Name in the create/edit dialog ("Tambah …" / "Ubah …") when it differs from the page title. */
  formTitle?: string;
  /** Shown above the create/edit form (e.g. terms the user accepts by saving). */
  formNotice?: ReactNode;
  description?: string;
  idKey?: string;
  searchable?: boolean;
  /** Shows a "Periode" filter (?from=&to=); the text says what it's measured on, e.g. "Tanggal ditambahkan". */
  periodFilter?: string;
  searchPlaceholder?: string;
  /** Backend .xlsx export of this list (e.g. "products/export") — shows an "Ekspor Excel" button using the current filters. */
  exportPath?: string;
  columns: ColumnConfig<T>[];
  fields: FieldConfig[];
  pageSize?: number;
  /** Runs after a successful create/update with the saved row's id and the submitted payload — for data that lives
   * behind its own endpoint (e.g. a printer's material list). A failure here is reported to the user. */
  afterSave?: (id: string, payload: Record<string, unknown>) => Promise<void>;
  /** Extra per-row action rendered before the built-in Ubah/Hapus buttons (e.g. a link to that row's audit log). */
  rowActions?: (row: T) => ReactNode;
  /** View and filter only — no Tambah/Ubah/Hapus (e.g. admins on sellers' products). */
  readOnly?: boolean;
  /** The Hapus dialog's text, when deleting isn't simply permanent (e.g. users with history are deactivated). */
  deleteDescription?: string;
  /** Loads the full row before the edit form opens, when the list row lacks fields the form needs (e.g. a product's variants). */
  loadRow?: (row: T) => Promise<T>;
}
