"use client";

import { useEffect, useRef, useState } from "react";
import type { Material as ThreeMaterial } from "three";
import { RotateCcw } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";

/**
 * Interactive 3D view of a print file (STL / 3MF) — drag to rotate, scroll or
 * pinch to zoom, right-drag / two fingers to pan. Loads the light mesh the
 * backend makes from the file (print-files/:id/model, format in the backend's
 * workers/printFileViewMesh.js), so even a 500 MB file opens quickly.
 * three.js is imported inside the effect: it only ever runs in the browser.
 */
export function PrintFile3DViewer({ printFileId, className = "" }: { printFileId: string; className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      try {
        const [THREE, { OrbitControls }, res] = await Promise.all([
          import("three"),
          import("three/addons/controls/OrbitControls.js"),
          fetch(`/api/backend/print-files/${printFileId}/model`, { credentials: "same-origin" }),
        ]);
        if (!res.ok) throw new Error(String(res.status));
        const buf = await res.arrayBuffer();
        if (disposed) return;
        const view = new DataView(buf);
        const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
        if (magic !== "PTPM") throw new Error("format");
        const nv = view.getUint32(8, true);
        const nt = view.getUint32(12, true);
        const positions = new Float32Array(buf, 16, nv * 3);
        const indices = new Uint32Array(buf.slice(16 + nv * 12, 16 + nv * 12 + nt * 12));

        // The file is z-up (as in the slicer); three.js is y-up.
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.rotateX(-Math.PI / 2);
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        // Centre on the bed, standing on it.
        geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        geometry.computeVertexNormals();
        const size = new THREE.Vector3();
        geometry.boundingBox!.getSize(size);

        const width = mount.clientWidth || 600;
        const height = mount.clientHeight || 400;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const mesh = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({ color: 0x9a6ee0, roughness: 0.55, metalness: 0.05, flatShading: true, side: THREE.DoubleSide }),
        );
        scene.add(mesh);

        // Bed grid: 10 mm squares, a little wider than the model.
        const bed = Math.max(20, Math.ceil((Math.max(size.x, size.z) * 1.6) / 10) * 10);
        const grid = new THREE.GridHelper(bed, Math.min(200, bed / 10), 0x8b7aa8, 0xcfc6dd);
        (grid.material as ThreeMaterial).transparent = true;
        (grid.material as ThreeMaterial).opacity = 0.7;
        scene.add(grid);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x8a80a0, 1.4));
        const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100000);
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(0.6, 1, 0.8);
        camera.add(sun); // light follows the view
        scene.add(camera);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        const radius = geometry.boundingSphere!.radius || 10;
        const target = new THREE.Vector3(0, size.y / 2, 0);
        const reset = () => {
          // ¾ view from the front-right, a bit above.
          const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.15;
          const az = THREE.MathUtils.degToRad(45), el = THREE.MathUtils.degToRad(28);
          camera.position.set(target.x + dist * Math.cos(el) * Math.sin(az), target.y + dist * Math.sin(el), target.z + dist * Math.cos(el) * Math.cos(az));
          camera.near = dist / 100;
          camera.far = dist * 100;
          camera.updateProjectionMatrix();
          controls.target.copy(target);
          controls.update();
        };
        reset();
        controls.minDistance = radius * 0.2;
        controls.maxDistance = radius * 20;
        resetRef.current = reset;

        let frame = 0;
        const loop = () => {
          frame = requestAnimationFrame(loop);
          controls.update();
          renderer.render(scene, camera);
        };
        loop();

        const ro = new ResizeObserver(() => {
          const w = mount.clientWidth, h = mount.clientHeight;
          if (!w || !h) return;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        });
        ro.observe(mount);

        cleanup = () => {
          cancelAnimationFrame(frame);
          ro.disconnect();
          controls.dispose();
          geometry.dispose();
          (mesh.material as ThreeMaterial).dispose();
          grid.geometry.dispose();
          (grid.material as ThreeMaterial).dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
        setState("ready");
      } catch {
        if (!disposed) setState("error");
      }
    })();

    return () => {
      disposed = true;
      resetRef.current = null;
      cleanup?.();
    };
  }, [printFileId]);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-border bg-surface-muted ${className}`}>
      <div ref={mountRef} className="absolute inset-0 touch-none" />
      {state === "loading" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-ink-soft">
          <Spinner className="size-6" /> Memuat model 3D…
        </div>
      )}
      {state === "error" && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-ink-soft">
          Model 3D tidak bisa dimuat. Coba lagi nanti, atau unduh filenya.
        </div>
      )}
      {state === "ready" && (
        <>
          <button
            type="button"
            onClick={() => resetRef.current?.()}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-surface/90 px-2 py-1 text-[11px] font-semibold text-ink shadow-sm hover:bg-surface"
          >
            <RotateCcw className="size-3.5" /> Reset tampilan
          </button>
          <p className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-surface/80 px-2 py-0.5 text-[10px] text-ink-soft">
            Seret untuk memutar · scroll untuk zoom · klik kanan untuk menggeser · kotak grid 10 mm
          </p>
        </>
      )}
    </div>
  );
}
