import { useEffect, useRef } from "react";

export function useDragPan() {
  const isPanning = useRef(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const panX = useRef(0);
  const panY = useRef(0);

  useEffect(() => {
    const getPanTarget = (): HTMLElement | null => {
      return document.getElementById("root") as HTMLElement;
    };

    const applyPan = () => {
      const target = getPanTarget();
      if (target) {
        target.style.transform = `translate(${panX.current}px, ${panY.current}px)`;
        target.style.transition = "none";
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 1) return;
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "BUTTON" || target.closest("button")) return;

      e.preventDefault();
      isPanning.current = true;
      startX.current = e.clientX;
      startY.current = e.clientY;
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isPanning.current) return;
      e.preventDefault();
      const dx = e.clientX - startX.current;
      const dy = e.clientY - startY.current;
      panX.current += dx;
      panY.current += dy;
      startX.current = e.clientX;
      startY.current = e.clientY;
      applyPan();
    };

    const onMouseUp = () => {
      if (isPanning.current) {
        isPanning.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };

    // Reset pan on Escape
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && (panX.current !== 0 || panY.current !== 0)) {
        panX.current = 0;
        panY.current = 0;
        const target = getPanTarget();
        if (target) {
          target.style.transform = "";
        }
      }
    };

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("keydown", onKeydown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("keydown", onKeydown);
    };
  }, []);
}
