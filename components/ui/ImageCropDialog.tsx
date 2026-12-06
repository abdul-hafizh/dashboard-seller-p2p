"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Loader2, Move, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/Button";

/** Longest side of the saved square photo. */
const OUTPUT_SIZE = 1200;
const MAX_ZOOM = 4;

interface ImageCropDialogProps {
  /** Object URL of a picked file, or a public URL of an uploaded photo (needs CORS). */
  src: string;
  title?: string;
  /** "n dari m" when several files are queued. */
  progress?: string;
  onCancel: () => void;
  /** The square crop as a JPEG. */
  onCrop: (blob: Blob) => void;
  /** Keep the photo as it is (only for a newly picked file). */
  onUseOriginal?: () => void;
}

/**
 * Square frame over the photo: drag to pick which part shows, zoom with the
 * slider or mouse wheel. Draws the visible part to a canvas — no library.
 */
export function ImageCropDialog({ src, title = "Atur Gambar", progress, onCancel, onCrop, onUseOriginal }: ImageCropDialogProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; x: number; y: number } | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState(320);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Escape closes only this dialog, not the product form under it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onCancel();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const scaleFor = useCallback(
    (z: number, f = frame) => (natural ? Math.max(f / natural.w, f / natural.h) * z : 1),
    [natural, frame],
  );

  const clamp = useCallback(
    (x: number, y: number, s: number, f = frame) => {
      if (!natural) return { x, y };
      const w = natural.w * s;
      const h = natural.h * s;
      return { x: Math.min(0, Math.max(f - w, x)), y: Math.min(0, Math.max(f - h, y)) };
    },
    [natural, frame],
  );

  // Load the photo (crossOrigin so an uploaded one can still be drawn to the canvas).
  // The parent gives each photo its own key, so this runs once per photo.
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      const f = frameRef.current?.clientWidth || 320;
      const s = Math.max(f / img.naturalWidth, f / img.naturalHeight);
      setFrame(f);
      setZoom(1);
      setPos({ x: (f - img.naturalWidth * s) / 2, y: (f - img.naturalHeight * s) / 2 });
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => setError("Gambar tidak bisa dibuka untuk diatur. Coba unggah ulang fotonya.");
    img.src = src;
  }, [src]);

  /** Zoom around the frame's centre. */
  const applyZoom = (next: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const s0 = scaleFor(zoom);
    const s1 = scaleFor(z);
    const cx = (frame / 2 - pos.x) / s0;
    const cy = (frame / 2 - pos.y) / s0;
    setZoom(z);
    setPos(clamp(frame / 2 - cx * s1, frame / 2 - cy * s1, s1));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!natural) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: pos.x, y: pos.y };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos(clamp(d.x + e.clientX - d.startX, d.y + e.clientY - d.startY, scaleFor(zoom)));
  };
  const onPointerUp = () => {
    drag.current = null;
    setDragging(false);
  };

  const save = () => {
    const img = imgRef.current;
    if (!img || !natural) return;
    const s = scaleFor(zoom);
    const side = frame / s;
    const out = Math.round(Math.min(OUTPUT_SIZE, side));
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out, out);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -pos.x / s, -pos.y / s, side, side, 0, 0, out, out);
    setSaving(true);
    try {
      canvas.toBlob(
        (blob) => {
          setSaving(false);
          if (blob) onCrop(blob);
          else setError("Gagal memotong gambar.");
        },
        "image/jpeg",
        0.9,
      );
    } catch {
      // A photo served without CORS taints the canvas.
      setSaving(false);
      setError("Gambar ini tidak bisa diatur ulang. Hapus lalu unggah ulang fotonya.");
    }
  };

  const s = scaleFor(zoom);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onCancel} />
      <div className="relative flex w-full max-w-md flex-col gap-4 rounded-2xl bg-surface p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink">{title}</h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
              <Move className="size-3.5" /> Geser foto untuk memilih bagian yang tampil{progress ? ` · ${progress}` : ""}
            </p>
          </div>
          <button type="button" onClick={onCancel} className="rounded-lg p-1 text-ink-faint hover:bg-surface-muted" aria-label="Tutup">
            <X className="size-5" />
          </button>
        </div>

        <div
          ref={frameRef}
          className="relative mx-auto aspect-square w-full max-w-[360px] touch-none select-none overflow-hidden rounded-xl bg-surface-muted"
          style={{ cursor: natural ? (dragging ? "grabbing" : "grab") : "default" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => natural && applyZoom(zoom - e.deltaY * 0.0015)}
        >
          {natural ? (
            // eslint-disable-next-line @next/next/no-img-element -- local/uploaded photo being cropped
            <img
              src={src}
              alt=""
              draggable={false}
              crossOrigin="anonymous"
              className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
              style={{ width: natural.w * s, height: natural.h * s, transform: `translate(${pos.x}px, ${pos.y}px)` }}
            />
          ) : !error ? (
            <div className="flex size-full items-center justify-center">
              <Loader2 className="size-6 animate-spin text-ink-faint" />
            </div>
          ) : null}
          {/* Rule-of-thirds guide */}
          {natural && (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button type="button" onClick={() => applyZoom(zoom - 0.25)} className="text-ink-soft" aria-label="Perkecil">
            <ZoomOut className="size-4" />
          </button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!natural}
            onChange={(e) => applyZoom(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-brand-purple"
            aria-label="Zoom"
          />
          <button type="button" onClick={() => applyZoom(zoom + 0.25)} className="text-ink-soft" aria-label="Perbesar">
            <ZoomIn className="size-4" />
          </button>
        </div>

        {error && <p className="rounded-lg bg-error/10 px-3 py-2 text-xs font-medium text-error">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Batal
          </Button>
          {onUseOriginal && (
            <Button type="button" variant="outline" onClick={onUseOriginal}>
              Pakai foto asli
            </Button>
          )}
          <Button type="button" onClick={save} loading={saving} disabled={!natural}>
            Simpan
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
