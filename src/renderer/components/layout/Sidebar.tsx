import { useWorkspaceStore } from "../../stores/workspace-store";

function shortPath(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.slice(-2).join("/");
}

export default function Sidebar() {
  const threads = useWorkspaceStore((state) => state.threads);
  const threadOrder = useWorkspaceStore((state) => state.threadOrder);
  const standaloneTerminals = useWorkspaceStore(
    (state) => state.standaloneTerminals,
  );
  const standaloneOrder = useWorkspaceStore((state) => state.standaloneOrder);
  const activeItemType = useWorkspaceStore((state) => state.activeItemType);
  const activeItemId = useWorkspaceStore((state) => state.activeItemId);
  const activeView = useWorkspaceStore((state) => state.activeView);
  const setActiveItem = useWorkspaceStore((state) => state.setActiveItem);
  const setActiveView = useWorkspaceStore((state) => state.setActiveView);
  const setNewThreadDialogOpen = useWorkspaceStore(
    (state) => state.setNewThreadDialogOpen,
  );

  const createStandaloneTerminal = async () => {
    const workspace = await window.pi.createStandaloneTerminal();
    const newestTerminal = workspace.standaloneTerminals[0];
    if (newestTerminal) {
      setActiveItem("terminal", newestTerminal.id);
    }
  };

  const deleteThread = async (id: string, title: string) => {
    if (!window.pi?.deleteThread) return;
    const confirmed = window.confirm(
      `从工作区移除"${title}"？\n\n此处仅关闭对话，不会删除已保存的 Pi 会话文件。`
    );
    if (!confirmed) return;
    await window.pi.deleteThread(id);
  };

  const deleteStandaloneTerminal = async (id: string, title: string) => {
    if (!window.pi?.deleteStandaloneTerminal) return;
    const confirmed = window.confirm(`关闭并从侧栏移除"${title}"？`);
    if (!confirmed) return;
    await window.pi.deleteStandaloneTerminal(id);
  };

  const renameThread = async (id: string, title: string) => {
    if (!window.pi?.renameThread) return;
    const nextTitle = window.prompt("重命名对话", title)?.trim();
    if (!nextTitle || nextTitle === title) return;
    await window.pi.renameThread(id, nextTitle);
  };

  const renameStandaloneTerminal = async (id: string, title: string) => {
    if (!window.pi?.renameStandaloneTerminal) return;
    const nextTitle = window.prompt("重命名终端", title)?.trim();
    if (!nextTitle || nextTitle === title) return;
    await window.pi.renameStandaloneTerminal(id, nextTitle);
  };

  const navItems = [
    {
      label: "搜索",
      action: () => setActiveView("chat"),
      active: false,
      icon: (
        <>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </>
      ),
    },
    {
      label: "插件",
      action: () => setActiveView("plugins"),
      active: activeView === "plugins",
      icon: (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </>
      ),
    },
    {
      label: "自动化",
      action: () => setActiveView("automations"),
      active: activeView === "automations",
      icon: (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </>
      ),
    },
  ];

  return (
    <aside className="drag-region flex h-full min-h-0 w-[288px] shrink-0 flex-col border-r border-pi-border-muted/80 bg-pi-bg-soft">
      <nav className="no-drag space-y-1 px-5 pb-4 pt-4">
        <button
          onClick={() => setNewThreadDialogOpen(true)}
          className={`flex w-full items-center gap-3 rounded-xl px-5 py-2.5 text-[13px] font-medium transition-colors ${
            activeView === "chat"
              ? "text-pi-text"
              : "text-pi-text-muted hover:bg-white/[0.045] hover:text-pi-text"
          }`}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-pi-text-dim"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          新建对话
        </button>

        {navItems.map((item) => (
          <button
            key={item.label}
            onClick={item.action}
            className={`flex w-full items-center gap-3 rounded-xl px-5 py-2 text-[13px] transition-colors ${
              item.active
                ? "bg-white/[0.055] text-pi-text"
                : "text-pi-text-muted hover:bg-white/[0.035] hover:text-pi-text"
            }`}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-pi-text-dim"
            >
              {item.icon}
            </svg>
            {item.label}
          </button>
        ))}
        <button
          onClick={createStandaloneTerminal}
          className="flex w-full items-center gap-3 rounded-xl px-5 py-2 text-[13px] text-pi-text-muted transition-colors hover:bg-white/[0.035] hover:text-pi-text"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-pi-text-dim"
          >
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
          终端
        </button>
      </nav>

      <div className="mt-6 px-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
        对话
      </div>
      <div className="no-drag pi-scroll-thin min-h-0 space-y-1 overflow-y-auto px-5">
        {threadOrder.map((id) => {
          const thread = threads[id];
          if (!thread) return null;
          const active = activeItemType === "thread" && activeItemId === id;
          return (
            <div key={id} className="group flex items-center gap-1.5">
              <button
                onClick={() => setActiveItem("thread", id)}
                className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-5 py-2 text-left transition-colors ${
                  active
                    ? "bg-white/[0.055] text-pi-text shadow-[inset_0_0_0_1px_rgba(255,255,255,0.035)]"
                    : "text-pi-text-muted hover:bg-white/[0.03] hover:text-pi-text"
                }`}
                title={`${thread.projectName} · ${shortPath(thread.cwd)}`}
              >
                {thread.isStreaming ? (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pi-accent animate-pulse" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-pi-accent/60" : "bg-transparent"}`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{thread.title}</div>
                  <div className="truncate pt-0.5 text-[11px] text-pi-text-dim">
                    {shortPath(thread.cwd)}
                  </div>
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1 opacity-0 transition-all group-hover:opacity-100 focus-within:opacity-100">
                <button
                  onClick={() => {
                    renameThread(id, thread.title).catch(console.error);
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-pi-text-dim hover:bg-white/[0.06] hover:text-pi-text"
                  aria-label={`重命名对话 ${thread.title}`}
                  title="重命名对话"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
                <button
                  onClick={() => {
                    deleteThread(id, thread.title).catch(console.error);
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-pi-text-dim hover:bg-white/[0.06] hover:text-pi-text"
                  aria-label={`Delete thread ${thread.title}`}
                  title="移除对话"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {standaloneOrder.length > 0 && (
        <>
          <div className="mt-6 px-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
            终端
          </div>
          <div className="no-drag pi-scroll-thin min-h-0 space-y-1 overflow-y-auto px-5 pb-4">
            {standaloneOrder.map((id) => {
              const terminal = standaloneTerminals[id];
              if (!terminal) return null;
              const active =
                activeItemType === "terminal" && activeItemId === id;
              return (
                <div key={id} className="group flex items-center gap-1.5">
                  <button
                    onClick={() => setActiveItem("terminal", id)}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-5 py-2 text-left transition-colors ${
                      active
                        ? "bg-white/[0.055] text-pi-text shadow-[inset_0_0_0_1px_rgba(255,255,255,0.035)]"
                        : "text-pi-text-muted hover:bg-white/[0.03] hover:text-pi-text"
                    }`}
                    title={shortPath(terminal.cwd)}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="shrink-0 text-pi-text-dim"
                    >
                      <polyline points="4 17 10 11 4 5" />
                      <line x1="12" y1="19" x2="20" y2="19" />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">
                        {terminal.title}
                      </div>
                      <div className="truncate pt-0.5 text-[11px] text-pi-text-dim">
                        {shortPath(terminal.cwd)}
                      </div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1 opacity-0 transition-all group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      onClick={() => {
                        renameStandaloneTerminal(id, terminal.title).catch(console.error);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-pi-text-dim hover:bg-white/[0.06] hover:text-pi-text"
                      aria-label={`重命名终端 ${terminal.title}`}
                      title="重命名终端"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => {
                        deleteStandaloneTerminal(id, terminal.title).catch(console.error);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-pi-text-dim hover:bg-white/[0.06] hover:text-pi-text"
                      aria-label={`Delete terminal ${terminal.title}`}
                      title="移除终端"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
