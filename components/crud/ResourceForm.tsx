"use client";

import { useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { FieldConfig } from "@/lib/resources/types";
import { toDateTimeInputValue, toTimeInputValue } from "@/lib/resources/format";
import { FormField } from "./FormFields";
import { Button } from "@/components/ui/Button";
import { variantRowsError, variantRowsFrom, type VariantRow } from "@/components/products/ProductVariantsField";
import { VIDEO_UPLOADING } from "@/components/products/ProductVideoField";

type FormValues = Record<string, unknown>;

function buildSchema(fields: FieldConfig[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    if (field.type === "location") continue;
    if (field.type === "boolean") {
      shape[field.name] = z.boolean().optional();
      continue;
    }
    if (field.type === "variants") {
      shape[field.name] = z
        .array(z.any())
        .optional()
        .superRefine((rows, ctx) => {
          const message = variantRowsError((rows ?? []) as VariantRow[]);
          if (message) ctx.addIssue({ code: "custom", message });
        });
      continue;
    }
    if (field.type === "multiselect") {
      shape[field.name] = z.array(z.string()).optional();
      continue;
    }
    if (field.type === "images") {
      shape[field.name] = field.required ? z.array(z.string()).min(1, `${field.label} wajib diisi`) : z.array(z.string()).optional();
      continue;
    }

    if (field.type === "video") {
      shape[field.name] = z.string().refine((v) => v !== VIDEO_UPLOADING, { message: "Tunggu video selesai diunggah" }).optional();
      continue;
    }

    let schema = z.string();
    if (field.type === "number") {
      schema = schema.refine((v) => v === "" || !Number.isNaN(Number(v)), {
        message: `${field.label} harus berupa angka`,
      });
    }

    shape[field.name] = field.required ? schema.min(1, `${field.label} wajib diisi`) : schema.optional();
  }
  return z.object(shape);
}

function buildDefaultValues(fields: FieldConfig[], initial?: Record<string, unknown>): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    if (field.type === "location") continue;
    const raw = initial?.[field.name] ?? field.defaultValue;
    if (field.type === "boolean") {
      values[field.name] = Boolean(raw);
    } else if (field.type === "multiselect" || field.type === "images") {
      values[field.name] = initial && field.initialFromRow ? field.initialFromRow(initial) : [];
    } else if (field.type === "variants") {
      values[field.name] = variantRowsFrom(raw);
    } else if (field.type === "time") {
      values[field.name] = toTimeInputValue(raw);
    } else if (field.type === "datetime") {
      values[field.name] = toDateTimeInputValue(raw);
    } else {
      values[field.name] = raw === null || raw === undefined ? "" : String(raw);
    }
  }
  return values;
}

function toPayload(fields: FieldConfig[], values: FormValues): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "location") continue;
    const raw = values[field.name];
    if (field.type === "boolean") {
      payload[field.name] = field.intBoolean ? (raw ? 1 : 0) : Boolean(raw);
    } else if (field.type === "multiselect" || field.type === "images") {
      payload[field.name] = Array.isArray(raw) ? raw : [];
    } else if (field.type === "variants") {
      payload[field.name] = ((raw as VariantRow[] | undefined) ?? []).map((r) => ({
        Id: r.Id || null,
        VariantName: r.VariantName.trim(),
        Weight: Number(r.Weight),
        Stock: r.Stock === "" ? 0 : Number(r.Stock),
        ImagePath: r.ImagePath || null,
      }));
    } else if (field.type === "number") {
      payload[field.name] = raw === "" || raw === undefined ? null : Number(raw);
    } else if (field.type === "datetime") {
      // datetime-local is the browser's local time — send it as an absolute instant.
      payload[field.name] = raw ? new Date(String(raw)).toISOString() : null;
    } else {
      payload[field.name] = raw === "" || raw === undefined ? null : raw;
    }
  }
  return payload;
}

/** Hides its field while field.hiddenWhen(values) is true. */
function HideWhen({ control, when, children }: { control: Control<FormValues>; when: NonNullable<FieldConfig["hiddenWhen"]>; children: React.ReactNode }) {
  const values = useWatch({ control }) as FormValues;
  return when(values) ? null : <>{children}</>;
}

/** A field's liveHint, re-rendered on its own as the form values change. */
function LiveHint({ control, render }: { control: Control<FormValues>; render: NonNullable<FieldConfig["liveHint"]> }) {
  const values = useWatch({ control }) as FormValues;
  return <>{render(values)}</>;
}

interface ResourceFormProps {
  fields: FieldConfig[];
  initialValues?: Record<string, unknown>;
  submitLabel: string;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}

export function ResourceForm({ fields, initialValues, submitLabel, onSubmit, onCancel }: ResourceFormProps) {
  const schema = buildSchema(fields);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: buildDefaultValues(fields, initialValues),
  });

  const submit = handleSubmit(async (values) => {
    await onSubmit(toPayload(fields, values));
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {fields.map((field) => {
        const body = (
          <div key={field.name}>
            <FormField field={field} register={register} errors={errors} watch={watch} setValue={setValue} />
            {field.liveHint && <LiveHint control={control} render={field.liveHint} />}
          </div>
        );
        return field.hiddenWhen ? (
          <HideWhen key={field.name} control={control} when={field.hiddenWhen}>
            {body}
          </HideWhen>
        ) : (
          body
        );
      })}

      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Batal
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
