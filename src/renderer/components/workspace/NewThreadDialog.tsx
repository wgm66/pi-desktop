import { useEffect, useState } from "react";
import { useWorkspaceStore } from "../../stores/workspace-store";
import type { ProjectInfo, SessionListItem } from "../../../shared/types";

function pathLabel(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.at(-1) || path;
}

export default function NewThreadDialog() {
  const open = useWorkspaceStore((state) => state.newThreadDialogOpen);
  const setOpen = useWorkspaceStore((state) => state.setNewThreadDialogOpen);
  const setActiveItem = useWorkspaceStore((state) => state.setActiveItem);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);

  useEffect(() => {
    if (!open) return;
    window.pi.listProjects().then(setProjects).catch(console.error);
    window.pi.listSessions().then(setSessions).catch(console.error);
  }, [open]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-6">
      <div className="w-full max-w-5xl rounded-[28px] border border-pi-border-muted bg-pi-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-pi-border-muted px-6 py-4">
          <div>
            <h2 className="text-lg font-medium text-pi-text">打开新对话</h2>
            <p className="text-sm text-pi-text-muted">
              从项目开始或恢复之前的 Pi 会话。
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="rounded-xl border border-pi-border-muted px-3 py-2 text-sm text-pi-text-muted hover:bg-pi-elevated"
          >
            关闭
          </button>
        </div>

        <div className="border-b border-pi-border-muted px-6 py-3">
          <button
            onClick={async () => {
              const folder = await window.pi.openFolderDialog();
              if (!folder) return;
              const workspace = await window.pi.createThread({
                cwd: folder,
                title: folder.split(/[\\/]/).pop() || folder,
              });
              setOpen(false);
              if (workspace.threads[0]) {
                setActiveItem("thread", workspace.threads[0].id);
              }
            }}
            className="pi-btn-gradient rounded-xl px-4 py-2 text-[13px] font-medium"
          >
            浏览文件夹…
          </button>
        </div>

        <div className="grid grid-cols-2 gap-0">
          <div className="border-r border-pi-border-muted p-6">
            <div className="text-xs uppercase tracking-[0.18em] text-pi-text-dim">
              项目
            </div>
            <div className="mt-4 space-y-2 max-h-[520px] overflow-y-auto">
              {projects.map((project) => (
                <button
                  key={project.path}
                  onClick={async () => {
                    const workspace = await window.pi.createThread({
                      cwd: project.path,
                      title: project.name,
                    });
                    setOpen(false);
                    if (workspace.threads[0]) {
                      setActiveItem("thread", workspace.threads[0].id);
                    }
                  }}
                  className="w-full rounded-2xl border border-transparent bg-pi-bg/60 px-4 py-3 text-left hover:border-pi-border-muted hover:bg-pi-info"
                >
                  <div className="text-sm font-medium text-pi-text">{project.name}</div>
                  <div className="mt-1 text-[11px] text-pi-text-dim break-all">
                    {project.path}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-6">
            <div className="text-xs uppercase tracking-[0.18em] text-pi-text-dim">
              最近会话
            </div>
            <div className="mt-4 space-y-2 max-h-[520px] overflow-y-auto">
              {sessions.map((session) => (
                <button
                  key={session.path}
                  onClick={async () => {
                    const workspace = await window.pi.createThread({
                      cwd: session.cwd,
                      sessionPath: session.path,
                      title: session.name || pathLabel(session.cwd),
                    });
                    setOpen(false);
                    if (workspace.threads[0]) {
                      setActiveItem("thread", workspace.threads[0].id);
                    }
                  }}
                  className="w-full rounded-2xl border border-transparent bg-pi-bg/60 px-4 py-3 text-left hover:border-pi-border-muted hover:bg-pi-info"
                >
                  <div className="text-sm font-medium text-pi-text">
                    {session.name || pathLabel(session.cwd)}
                  </div>
                  <div className="mt-1 text-xs text-pi-text-muted">{session.cwd}</div>
                  {session.firstMessage && (
                    <div className="mt-2 line-clamp-2 text-[11px] text-pi-text-dim">
                      {session.firstMessage}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
