import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceStore } from "../../stores/workspace-store";

const LEVELS = [
  { value: "off", label: "关闭", color: "var(--pi-thinking-off)" },
  { value: "minimal", label: "极简", color: "var(--pi-thinking-minimal)" },
  { value: "low", label: "低", color: "var(--pi-thinking-low)" },
  { value: "medium", label: "中", color: "var(--pi-thinking-medium)" },
  { value: "high", label: "高", color: "var(--pi-thinking-high)" },
  { value: "xhigh", label: "最大", color: "var(--pi-thinking-xhigh)" },
] as const;

interface Props {
  threadId: string;
}

export default function ThinkingSelector({ threadId }: Props) {
  const thinkingLevel = useWorkspaceStore(
    (state) => state.threads[threadId]?.thinkingLevel || "medium"
  );
  const setThinkingLevel = useWorkspaceStore(
    (state) => state.setThreadThinkingLevel
  );
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const currentLevel = LEVELS.find((l) => l.value === thinkingLevel) || LEVELS[3];

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node) &&
          menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useLayoutEffect(() => {
    if (open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({
        top: rect.top - 8,
        left: rect.left,
      });
    }
  }, [open]);

  const handleSelect = (value: string) => {
    setOpen(false);
    setThinkingLevel(threadId, value);
    window.pi.setThinkingLevel(threadId, value);
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] text-pi-text-muted hover:bg-white/[0.05] transition-colors"
      >
        <span
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: currentLevel.color }}
        />
        <span className="text-pi-text">{currentLevel.label}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          className="pi-control-menu fixed w-[180px] rounded-xl z-[9999] py-1"
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            transform: "translateY(-100%)",
          }}
        >
          <div className="px-3 pt-2 pb-1.5 text-[10px] uppercase tracking-[0.16em] text-pi-text-dim">
            推理
          </div>
          {LEVELS.map((level) => (
            <button
              key={level.value}
              onClick={() => handleSelect(level.value)}
              className={`w-full text-left px-3 py-2 text-[13px] flex items-center gap-2 hover:bg-white/[0.05] transition-colors ${
                thinkingLevel === level.value ? "text-pi-text" : "text-pi-text-muted"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: level.color }}
              />
              <span className="flex-1">{level.label}</span>
              {thinkingLevel === level.value && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-pi-accent">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}
