import { useMemo } from "react";
import { useWorkspaceStore } from "../../stores/workspace-store";

export default function TopBar() {
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const toggleInspector = useWorkspaceStore((state) => state.toggleInspector);
  const toggleBottomPanel = useWorkspaceStore((state) => state.toggleBottomPanel);
  const activeView = useWorkspaceStore((state) => state.activeView);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const inspectorOpen = useWorkspaceStore((state) => state.inspectorOpen);
  const bottomPanelOpen = useWorkspaceStore((state) => state.bottomPanelOpen);
  const activeItemType = useWorkspaceStore((state) => state.activeItemType);
  const activeItemId = useWorkspaceStore((state) => state.activeItemId);
  const threads = useWorkspaceStore((state) => state.threads);
  const standaloneTerminals = useWorkspaceStore((state) => state.standaloneTerminals);

  const activeThread = activeItemType === "thread" && activeItemId
    ? threads[activeItemId]
    : null;
  const activeTerminal =
    activeItemType === "terminal" && activeItemId
      ? standaloneTerminals[activeItemId]
      : null;

  const title = useMemo(() => {
    if (activeView === "plugins") {
      return "插件";
    }
    if (activeView === "automations") {
      return "自动化";
    }
    if (activeThread) {
      return `${activeThread.projectName} / ${activeThread.title}`;
    }
    if (activeTerminal) {
      return activeTerminal.title;
    }
    return "Pi Desktop";
  }, [activeTerminal, activeThread, activeView]);

  const noDrag = { WebkitAppRegion: "no-drag" } as React.CSSProperties;

  return (
    <div
      className="drag-region flex h-11 shrink-0 items-center gap-2 border-b border-pi-border-muted/80 bg-pi-bg px-3"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div className="no-drag flex shrink-0 items-center gap-1.5 pl-[90px]">
        <button
          onClick={toggleSidebar}
          className={`flex h-7 w-7 items-center justify-center rounded-[9px] border transition-colors ${
            sidebarOpen
              ? "border-pi-border bg-white/[0.04] text-pi-text"
              : "border-transparent text-pi-text-dim hover:border-pi-border-muted hover:bg-white/[0.025] hover:text-pi-text"
          }`}
          style={noDrag}
          aria-label="切换侧栏"
          title="切换侧栏"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="9" y1="4" x2="9" y2="20" />
          </svg>
        </button>
        <button
          onClick={toggleBottomPanel}
          className={`flex h-7 w-7 items-center justify-center rounded-[9px] border transition-colors ${
            bottomPanelOpen
              ? "border-pi-border bg-white/[0.04] text-pi-text"
              : "border-transparent text-pi-text-dim hover:border-pi-border-muted hover:bg-white/[0.025] hover:text-pi-text"
          }`}
          style={noDrag}
          aria-label="切换终端"
          title="切换终端"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="3" y1="14" x2="21" y2="14" />
          </svg>
        </button>
      </div>

      <div className="min-w-0 flex-1 px-6 text-center">
        <div className="truncate text-[12px] font-medium tracking-[-0.01em] text-pi-text-muted/90">
          {title}
        </div>
      </div>

      {activeView === "chat" && activeThread?.currentModel && (
        <div
          className="rounded-full border border-pi-border-muted/80 bg-white/[0.02] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.08em] text-pi-text-dim"
          style={noDrag}
        >
          {activeThread.currentModel.name || activeThread.currentModel.id}
        </div>
      )}
      <button
        onClick={toggleInspector}
        className={`flex h-7 w-7 items-center justify-center rounded-[9px] border transition-colors ${
          inspectorOpen
            ? "border-pi-border bg-white/[0.04] text-pi-text"
            : "border-transparent text-pi-text-dim hover:border-pi-border-muted hover:bg-white/[0.025] hover:text-pi-text"
        }`}
        style={noDrag}
        aria-label="切换检查器"
        title="切换检查器"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="15" y1="4" x2="15" y2="20" />
        </svg>
      </button>
    </div>
  );
}
