import { useEffect } from "react";
import { useWorkspaceBootstrap } from "./hooks/useWorkspaceBootstrap";
import { useWorkspaceStore } from "./stores/workspace-store";
import Sidebar from "./components/layout/Sidebar";
import TopBar from "./components/layout/TopBar";
import InputBar from "./components/layout/InputBar";
import MessageList from "./components/chat/MessageList";
import TerminalSurface from "./components/panels/TerminalSurface";
import RightPanel from "./components/panels/RightPanel";
import NewThreadDialog from "./components/workspace/NewThreadDialog";
import PluginsManager from "./components/management/PluginsManager";
import AutomationsManager from "./components/management/AutomationsManager";
import { useZoomShortcuts } from "./hooks/useZoomShortcuts";
import { useDragPan } from "./hooks/useDragPan";

function ThreadTerminalPane({ threadId }: { threadId: string }) {
  const thread = useWorkspaceStore((state) => state.threads[threadId]);
  const attachThreadTerminal = useWorkspaceStore((state) => state.attachThreadTerminal);
  const hydrateTerminal = useWorkspaceStore((state) => state.hydrateTerminal);

  useEffect(() => {
    if (!thread || thread.terminalId) return;
    window.pi
      .ensureThreadTerminal(threadId)
      .then((terminal) => {
        hydrateTerminal(terminal);
        attachThreadTerminal(threadId, terminal.id);
      })
      .catch(console.error);
  }, [attachThreadTerminal, hydrateTerminal, thread, threadId]);

  if (!thread?.terminalId) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-pi-text-dim">
        正在打开项目终端...
      </div>
    );
  }

  return <TerminalSurface terminalId={thread.terminalId} />;
}

function EmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center text-sm text-pi-text-dim">
      打开一个对话或启动独立终端。
    </div>
  );
}

export default function App() {
  useWorkspaceBootstrap();
  useZoomShortcuts();
  useDragPan();

  const ready = useWorkspaceStore((state) => state.ready);
  const error = useWorkspaceStore((state) => state.error);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const inspectorOpen = useWorkspaceStore((state) => state.inspectorOpen);
  const bottomPanelOpen = useWorkspaceStore((state) => state.bottomPanelOpen);
  const activeItemType = useWorkspaceStore((state) => state.activeItemType);
  const activeItemId = useWorkspaceStore((state) => state.activeItemId);
  const activeView = useWorkspaceStore((state) => state.activeView);
  const threads = useWorkspaceStore((state) => state.threads);
  const standaloneTerminals = useWorkspaceStore((state) => state.standaloneTerminals);

  const activeThread =
    activeItemType === "thread" && activeItemId ? threads[activeItemId] : null;
  const activeStandaloneTerminal =
    activeItemType === "terminal" && activeItemId
      ? standaloneTerminals[activeItemId]
      : null;

  return (
    <div className="flex h-screen w-screen min-h-0 flex-col overflow-hidden bg-pi-bg text-pi-text">
      <TopBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && <Sidebar />}

        <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden">
          {!ready ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-pi-accent border-t-transparent" />
                <p className="text-pi-text-muted">正在加载 Pi 工作区...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="max-w-lg rounded-2xl border border-pi-error/30 bg-pi-tool-error-bg p-6">
                <h3 className="mb-2 text-pi-error font-medium">初始化失败</h3>
                <p className="text-sm text-pi-text-muted">{error}</p>
              </div>
            </div>
          ) : activeView === "plugins" ? (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <PluginsManager />
            </div>
          ) : activeView === "automations" ? (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <AutomationsManager />
            </div>
          ) : activeThread ? (
            <div className="no-drag flex min-h-0 flex-1 overflow-hidden">
              <div
                className={`grid min-w-0 min-h-0 flex-1 overflow-hidden ${
                  bottomPanelOpen
                    ? "grid-rows-[minmax(0,1fr)_260px_auto]"
                    : "grid-rows-[minmax(0,1fr)_auto]"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <MessageList threadId={activeThread.id} />
                </div>

                {bottomPanelOpen && (
                  <div className="min-h-0 border-t border-pi-border-muted bg-pi-bg-soft">
                    <ThreadTerminalPane threadId={activeThread.id} />
                  </div>
                )}

                <InputBar threadId={activeThread.id} />
              </div>

              {inspectorOpen && <RightPanel threadId={activeThread.id} />}
            </div>
          ) : activeStandaloneTerminal ? (
            <div className="no-drag grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
              <div className="border-b border-pi-border-muted px-4 py-2 text-[12px] text-pi-text-dim">
                {activeStandaloneTerminal.cwd}
              </div>
              <div className="min-h-0 flex-1 bg-pi-bg-soft">
                <TerminalSurface terminalId={activeStandaloneTerminal.terminalId} />
              </div>
            </div>
          ) : (
            <EmptyState />
          )}
        </div>
      </div>

      <NewThreadDialog />
    </div>
  );
}
