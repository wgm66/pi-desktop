import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceStore } from "../../stores/workspace-store";
import type { ModelInfo } from "../../../shared/types";

interface Props {
  threadId: string;
}

export default function ModelSelector({ threadId }: Props) {
  const currentModel = useWorkspaceStore(
    (state) => state.threads[threadId]?.currentModel
  );
  const setModel = useWorkspaceStore((state) => state.setThreadModel);
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (open) {
      if (!window.pi?.getModels) {
        setModels(currentModel ? [currentModel] : []);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      window.pi
        .getModels(threadId)
        .then((nextModels) => setModels(nextModels))
        .catch((err) =>
          setError(err instanceof Error ? err.message : String(err))
        )
        .finally(() => setLoading(false));
    }
  }, [currentModel, open, threadId]);

  useEffect(() => {
    setModels([]);
    setError(null);
    setOpen(false);
  }, [threadId]);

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

  const handleSelect = async (model: ModelInfo) => {
    if (!window.pi?.setModel) return;
    setLoading(true);
    setError(null);
    try {
      const result = await window.pi.setModel(threadId, model.provider, model.id);
      if (result) {
        setModel(threadId, result);
        setOpen(false);
      } else {
        setError("Pi 未接受该模型。");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] text-pi-text-muted hover:bg-white/[0.05] transition-colors"
      >
        <span className="truncate max-w-[160px] text-pi-text">
          {loading ? "加载中…" : currentModel?.name || currentModel?.id || "选择模型"}
        </span>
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
          className="pi-control-menu fixed w-[280px] rounded-xl z-[9999]"
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            transform: "translateY(-100%)",
          }}
        >
          <div className="px-3 pt-2.5 pb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-pi-text-dim">
            模型
          </div>
          <div className="pi-scroll-thin max-h-[320px] overflow-y-auto pb-1.5">
            {loading ? (
              <div className="px-3 py-3 text-xs text-pi-text-dim">正在加载模型…</div>
            ) : error ? (
              <div className="px-3 py-3 text-xs text-pi-error">{error}</div>
            ) : models.length === 0 ? (
              <div className="px-3 py-3 text-xs text-pi-text-dim">
                暂无可用模型。
              </div>
            ) : (
              models.map((model) => {
                const selected =
                  currentModel?.id === model.id &&
                  currentModel?.provider === model.provider;
                return (
                  <button
                    key={`${model.provider}/${model.id}`}
                    onClick={() => handleSelect(model)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-white/[0.05]"
                  >
                    <span className="min-w-0 flex-1 truncate text-[13px] text-pi-text">
                      {model.name || model.id}
                    </span>
                    {selected && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-pi-accent shrink-0">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
