import { useEffect, useCallback } from "react";

const ZOOM_STEP = 0.2;
const MAX_ZOOM = 3.0;
const MIN_ZOOM = -1.5;

const STORAGE_KEY = "pi-desktop-zoom";

function getStoredZoom(): number {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? parseFloat(stored) : 0;
  } catch {
    return 0;
  }
}

function storeZoom(level: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(level));
  } catch {}
}

export function useZoomShortcuts() {
  const applyZoom = useCallback((level: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, level));
    document.body.style.zoom = String(clamped + 1);
    storeZoom(clamped);
  }, []);

  useEffect(() => {
    const stored = getStoredZoom();
    if (stored !== 0) {
      document.body.style.zoom = String(stored + 1);
    }

    // Keyboard shortcuts: Ctrl++/Ctrl+-/Ctrl+0
    const keyHandler = (e: KeyboardEvent) => {
      const isCtrl = e.ctrlKey || e.metaKey;
      if (!isCtrl) return;

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        const current = getStoredZoom();
        applyZoom(current + ZOOM_STEP);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        const current = getStoredZoom();
        applyZoom(current - ZOOM_STEP);
      } else if (e.key === "0") {
        e.preventDefault();
        applyZoom(0);
      }
    };

    // Wheel zoom: Ctrl+wheel zooms, plain wheel scrolls natively
    const wheelHandler = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const current = getStoredZoom();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyZoom(current + delta);
    };

    window.addEventListener("keydown", keyHandler);
    window.addEventListener("wheel", wheelHandler, { passive: false });
    return () => {
      window.removeEventListener("keydown", keyHandler);
      window.removeEventListener("wheel", wheelHandler);
    };
  }, [applyZoom]);
}
