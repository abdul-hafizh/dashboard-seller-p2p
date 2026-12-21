"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Video, X } from "lucide-react";
import type { FieldErrors, UseFormSetValue, UseFormWatch } from "react-hook-form";
import { apiFetch, ApiError } from "@/lib/api-client";
import type { FieldConfig } from "@/lib/resources/types";
import { toPublicAssetUrl } from "@/lib/resources/format";
import { Button } from "@/components/ui/Button";
import { FieldLabel, FieldError } from "@/components/ui/FieldLabel";

type FormValues = Record<string, unknown>;

/** The field's value while a video is still being sent — the form can't be saved with it. */
export const VIDEO_UPLOADING = "__uploading__";

// Same limits as api-meshy utils/productVideo.js, which checks them again.
const MAX_BYTES = 300 * 1024 * 1024;
const MIN_SECONDS = 10;
const MAX_SECONDS = 20;
const CHUNK_TRIES = 3;

class UploadCancelled extends Error {}

/** The video's length in seconds. Rejects when this browser can't play the file. */
function readSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const end = (seconds: number | null) => {
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      if (seconds === null) reject(new Error("Video tidak bisa dibaca. Gunakan MP4 dengan codec H.264."));
      else resolve(seconds);
    };
    const timer = setTimeout(() => end(null), 20_000);
    video.preload = "metadata";
    // No picture size = the browser only recognises the sound (e.g. an HEVC clip it can't decode).
    video.onloadedmetadata = () => end(video.videoWidth > 0 && Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => end(null);
    video.src = url;
  });
}

/** Sends the file in chunks (server-side proxies limit one request's size and time) → its public path. */
async function uploadVideo(file: File, onProgress: (percent: number) => void, isCancelled: () => boolean): Promise<string> {
  const start = await apiFetch<{ UploadId: string; ChunkSize: number }>("product-videos", { method: "POST", json: { Size: file.size } });
  const { UploadId, ChunkSize } = start.data;
  const stopIfCancelled = () => {
    if (!isCancelled()) return;
    void apiFetch(`product-videos/${UploadId}`, { method: "DELETE" }).catch(() => {});
    throw new UploadCancelled();
  };

  for (let offset = 0; offset < file.size; offset += ChunkSize) {
    for (let attempt = 1; ; attempt++) {
      stopIfCancelled();
      try {
        const formData = new FormData();
        formData.append("chunk", file.slice(offset, offset + ChunkSize), "chunk");
        await apiFetch(`product-videos/${UploadId}/chunks`, { method: "POST", formData, query: { offset } });
        break;
      } catch (err) {
        // A refusal (4xx) won't change on a retry; a dropped connection might.
        const refused = err instanceof ApiError && err.status < 500;
        if (refused || attempt >= CHUNK_TRIES) throw err;
        await new Promise((r) => setTimeout(r, attempt * 1500));
      }
    }
    onProgress(Math.min(99, Math.floor(((offset + ChunkSize) / file.size) * 100)));
  }
  stopIfCancelled();
  const done = await apiFetch<{ FilePath: string }>(`product-videos/${UploadId}/finish`, { method: "POST", json: { Size: file.size } });
  return done.data.FilePath;
}

interface Props {
  field: FieldConfig;
  watch: UseFormWatch<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  errors: FieldErrors<FormValues>;
}

/** One optional video for the whole product (10–20 seconds, up to 300 MB) — not tied to its variants. */
export function ProductVideoField({ field, watch, setValue, errors }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  // The upload in progress; replaced or cleared = that upload is cancelled.
  const jobRef = useRef<symbol | null>(null);
  // The saved video, put back when a new upload fails or is cancelled.
  const previousRef = useRef("");
  const value = (watch(field.name) as string | undefined) ?? "";
  const url = value === VIDEO_UPLOADING ? null : toPublicAssetUrl(value);
  const uploading = progress !== null;
  const error = errors[field.name]?.message as string | undefined;

  // Closing the form stops the upload.
  useEffect(() => () => {
    jobRef.current = null;
  }, []);

  const set = (next: string) => setValue(field.name, next, { shouldDirty: true, shouldValidate: next !== VIDEO_UPLOADING });

  const pick = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    if (!/\.(mp4|mov|m4v)$/i.test(file.name)) return void toast.error("Hanya video MP4 atau MOV.");
    if (file.size > MAX_BYTES) {
      return void toast.error(`Ukuran video maksimal 300 MB (file ini ${Math.ceil(file.size / 1024 / 1024)} MB).`);
    }

    const job = Symbol("upload");
    previousRef.current = value;
    jobRef.current = job;
    const isCancelled = () => jobRef.current !== job;
    setProgress(0);
    set(VIDEO_UPLOADING);
    try {
      const seconds = Math.round(await readSeconds(file));
      if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
        throw new Error(`Durasi video harus ${MIN_SECONDS}–${MAX_SECONDS} detik (video ini ${seconds} detik).`);
      }
      if (isCancelled()) throw new UploadCancelled();
      const path = await uploadVideo(file, (p) => !isCancelled() && setProgress(p), isCancelled);
      if (isCancelled()) return;
      set(path);
    } catch (err) {
      if (err instanceof UploadCancelled || isCancelled()) return;
      set(previousRef.current);
      toast.error(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Gagal mengunggah video. Periksa koneksi lalu coba lagi.");
    } finally {
      if (!isCancelled()) {
        jobRef.current = null;
        setProgress(null);
      }
    }
  };

  const cancel = () => {
    jobRef.current = null;
    setProgress(null);
    set(previousRef.current);
  };

  return (
    <div>
      <FieldLabel required={field.required}>{field.label}</FieldLabel>
      {uploading ? (
        <div className="rounded-xl border border-border bg-surface-muted p-3.5">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-ink-soft">
            <span>Mengunggah video… {progress}%</span>
            <button type="button" onClick={cancel} className="inline-flex items-center gap-1 text-ink-faint hover:text-error">
              <X className="size-3.5" /> Batalkan
            </button>
          </div>
          <div
            role="progressbar"
            aria-label="Progres unggah video"
            aria-valuenow={progress ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-border"
          >
            <div className="h-full rounded-full bg-brand-purple transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {url ? (
            <video key={url} src={url} controls preload="metadata" playsInline className="max-h-56 max-w-full rounded-xl border border-border bg-black sm:max-w-72" />
          ) : (
            <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted">
              <Video className="size-5 text-ink-faint" />
            </div>
          )}
          <div className="flex flex-col items-start gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              {url ? "Ganti Video" : "Unggah Video"}
            </Button>
            {url && (
              <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-faint hover:text-error" onClick={() => set("")}>
                <X className="size-3.5" /> Hapus video
              </button>
            )}
          </div>
        </div>
      )}
      <input ref={inputRef} type="file" accept="video/mp4,video/quicktime,.mp4,.mov,.m4v" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <FieldError message={error} />
      {field.helpText && !error && <p className="mt-1 text-xs text-ink-faint">{field.helpText}</p>}
    </div>
  );
}
