"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Crop, ImagePlus, Loader2, Star, X } from "lucide-react";
import type { UseFormSetValue, UseFormWatch, FieldErrors } from "react-hook-form";
import { apiFetch, ApiError } from "@/lib/api-client";
import type { FieldConfig } from "@/lib/resources/types";
import { toPublicAssetUrl } from "@/lib/resources/format";
import { FieldLabel, FieldError } from "@/components/ui/FieldLabel";
import { ImageCropDialog } from "@/components/ui/ImageCropDialog";

type FormValues = Record<string, unknown>;

interface MultiImageFieldProps {
  field: FieldConfig;
  watch: UseFormWatch<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  errors: FieldErrors<FormValues>;
}

const ACCEPT = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

/** What the crop dialog is working on: queued new files, or re-cropping an uploaded photo. */
type CropJob = { kind: "new"; file: File; url: string } | { kind: "existing"; index: number; url: string };

async function uploadImage(blob: Blob, name: string): Promise<string> {
  const formData = new FormData();
  formData.append("image", blob instanceof File ? blob : new File([blob], name, { type: blob.type || "image/jpeg" }));
  const res = await apiFetch<{ FilePath: string }>("uploaded-images", { method: "POST", formData });
  return res.data.FilePath;
}

const croppedName = (name: string) => `${name.replace(/\.[^.]+$/, "") || "foto"}-crop.jpg`;

/**
 * Several photos for one item: the first is the main one (list, cart, order).
 * Each new photo opens the crop dialog first; uploaded ones can be re-cropped,
 * moved or made the main photo.
 */
export function MultiImageField({ field, watch, setValue, errors }: MultiImageFieldProps) {
  const max = field.maxImages ?? 8;
  const inputRef = useRef<HTMLInputElement>(null);
  const value = watch(field.name);
  const images = Array.isArray(value) ? (value as string[]) : [];
  const [queue, setQueue] = useState<File[]>([]);
  const queueRef = useRef<File[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [job, setJob] = useState<CropJob | null>(null);
  const [uploading, setUploading] = useState(false);
  const error = errors[field.name]?.message as string | undefined;

  const set = (list: string[]) => setValue(field.name, list, { shouldValidate: true, shouldDirty: true });

  /** Opens the crop dialog on the next queued file (or ends the queue). */
  const startNext = (list: File[]) => {
    const [file, ...rest] = list;
    queueRef.current = rest;
    setQueue(rest);
    setJob(file ? { kind: "new", file, url: URL.createObjectURL(file) } : null);
  };

  const closeJob = (current: CropJob) => {
    if (current.kind === "new") URL.revokeObjectURL(current.url);
    setJob(null);
  };

  // A picked file's preview URL is freed if the form closes mid-crop.
  const jobRef = useRef<CropJob | null>(null);
  useEffect(() => {
    jobRef.current = job;
  }, [job]);
  useEffect(() => () => {
    if (jobRef.current?.kind === "new") URL.revokeObjectURL(jobRef.current.url);
  }, []);

  const pick = (files: FileList | null) => {
    if (!files?.length) return;
    const room = max - images.length;
    const valid = Array.from(files).filter((f) => ACCEPT.includes(f.type));
    if (valid.length < files.length) toast.error("Hanya gambar PNG, JPG, atau WEBP.");
    if (valid.length > room) toast.error(`Maksimal ${max} gambar — ${Math.max(0, room)} lagi yang bisa ditambah.`);
    const take = valid.slice(0, Math.max(0, room));
    if (take.length) {
      setQueueTotal(take.length);
      startNext(take);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const finish = async (blob: Blob | null) => {
    const current = job;
    if (!current) return;
    closeJob(current);
    if (!blob) return;
    setUploading(true);
    try {
      if (current.kind === "new") {
        const path = await uploadImage(blob, blob === current.file ? current.file.name : croppedName(current.file.name));
        set([...(watch(field.name) as string[] | undefined ?? []), path].slice(0, max));
      } else {
        const path = await uploadImage(blob, "foto-crop.jpg");
        const list = [...images];
        list[current.index] = path;
        set(list);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Gagal mengunggah gambar.");
    } finally {
      setUploading(false);
      if (current.kind === "new") startNext(queueRef.current);
    }
  };

  const cancelJob = () => {
    if (!job) return;
    closeJob(job);
    // Cancelling one queued photo skips just that one.
    if (job.kind === "new") startNext(queueRef.current);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length) return;
    const list = [...images];
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    set(list);
  };

  const position = queueTotal > 1 && job?.kind === "new" ? `${queueTotal - queue.length} dari ${queueTotal}` : undefined;

  return (
    <div>
      <FieldLabel required={field.required}>{field.label}</FieldLabel>
      <div className="flex flex-wrap gap-3">
        {images.map((path, i) => {
          const url = toPublicAssetUrl(path);
          return (
            <div key={`${path}-${i}`} className="group relative size-24 overflow-hidden rounded-xl border border-border bg-surface-muted">
              {url && (
                // eslint-disable-next-line @next/next/no-img-element -- externally-hosted upload
                <img src={url} alt={`${field.label} ${i + 1}`} className="size-full object-cover" />
              )}
              {i === 0 && (
                <span className="absolute left-1 top-1 rounded-md bg-brand-purple px-1.5 py-0.5 text-[10px] font-bold text-white">Utama</span>
              )}
              <button
                type="button"
                onClick={() => set(images.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white hover:bg-error"
                aria-label="Hapus gambar"
              >
                <X className="size-3.5" />
              </button>
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/55 px-1 py-0.5 text-white">
                <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="p-0.5 disabled:opacity-30" aria-label="Geser ke kiri">
                  <ChevronLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  // Fresh URL: a cached copy fetched without CORS can't be drawn to the canvas.
                  onClick={() => url && setJob({ kind: "existing", index: i, url: `${url}${url.includes("?") ? "&" : "?"}crop=${Date.now()}` })}
                  className="p-0.5"
                  aria-label="Atur posisi gambar"
                  title="Crop / geser"
                >
                  <Crop className="size-3.5" />
                </button>
                {i > 0 && (
                  <button type="button" onClick={() => move(i, 0)} className="p-0.5" aria-label="Jadikan gambar utama" title="Jadikan utama">
                    <Star className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === images.length - 1}
                  className="p-0.5 disabled:opacity-30"
                  aria-label="Geser ke kanan"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {images.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading || !!job}
            className="flex size-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-surface-muted text-ink-faint hover:border-brand-purple hover:text-brand-purple disabled:opacity-60"
          >
            {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            <span className="text-[11px] font-semibold">{uploading ? "Mengunggah…" : "Tambah"}</span>
          </button>
        )}
        <input ref={inputRef} type="file" multiple accept={ACCEPT.join(",")} className="hidden" onChange={(e) => pick(e.target.files)} />
      </div>
      <FieldError message={error} />
      {!error && (
        <p className="mt-1 text-xs text-ink-faint">
          {field.helpText ?? `Maksimal ${max} gambar. Gambar pertama jadi gambar utama.`} ({images.length}/{max})
        </p>
      )}

      {job && (
        <ImageCropDialog
          key={job.url}
          src={job.url}
          title={job.kind === "new" ? "Atur Gambar Baru" : "Atur Ulang Gambar"}
          progress={position}
          onCancel={cancelJob}
          onCrop={(blob) => finish(blob)}
          onUseOriginal={job.kind === "new" ? () => finish(job.file) : undefined}
        />
      )}
    </div>
  );
}
