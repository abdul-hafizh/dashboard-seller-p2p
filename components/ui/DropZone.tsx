"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DropZoneProps {
  /** Files dropped here (only when something with files is dropped). */
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  /** Shown over the area while files are dragged over it. */
  label?: string;
  className?: string;
  children: ReactNode;
}

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

/**
 * Lets files be dragged from the computer onto [children]: highlights the area
 * while they're over it and hands them to [onFiles] on drop. Clicking/picking
 * stays the children's job (an existing upload button keeps working).
 * A zone inside another one (e.g. "replace this file" in a list) takes over
 * while the files are over it.
 */
export function DropZone({ onFiles, disabled, label = "Lepaskan file di sini", className, children }: DropZoneProps) {
  const [over, setOver] = useState(false);
  // dragenter/leave fire for every child element — count them so the highlight doesn't flicker.
  const depth = useRef(0);

  return (
    <div
      className={cn("relative", className)}
      onDragEnter={(e) => {
        if (disabled || !hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        // Needed for the drop to happen at all — and, while disabled, so the
        // browser doesn't open the dropped file instead of staying on the page.
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = disabled ? "none" : "copy";
      }}
      onDragLeave={(e) => {
        if (disabled || !hasFiles(e)) return;
        e.stopPropagation();
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        if (disabled) return;
        depth.current = 0;
        setOver(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length) onFiles(files);
      }}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-brand-purple bg-brand-purple/10 backdrop-blur-[1px]">
          <span className="rounded-lg bg-surface px-3 py-1.5 text-xs font-bold text-brand-purple shadow">{label}</span>
        </div>
      )}
    </div>
  );
}
