import { useEffect } from "react";
import { useWorkspaceStore } from "../../stores/workspace-store";
import type { GitState } from "../../../shared/types";

interface Props {
  threadId: string;
}

const PREVIEW_GIT_STATE: GitState = {
  repoRoot: null,
  branch: null,
  branches: [],
  files: [],
  stagedCount: 0,
  unstagedCount: 0,
  clean: true,
};

function diffLineClass(line: string): string {
  if (line.startsWith("+") && !line.startsWith("+++")) return "text-pi-success";
  if (line.startsWith("-") && !line.startsWith("---")) return "text-pi-error";
  if (line.startsWith("@@")) return "text-pi-warning";
  return "text-pi-text-muted";
}

export default function GitPanel({ threadId }: Props) {
  const gitPanel = useWorkspaceStore(
    (state) => state.gitByThread[threadId] || null
  );
  const setGitState = useWorkspaceStore((state) => state.setGitState);
  const setGitDiff = useWorkspaceStore((state) => state.setGitDiff);
  const setGitLoading = useWorkspaceStore((state) => state.setGitLoading);
  const setGitError = useWorkspaceStore((state) => state.setGitError);
  const setGitSelectedPath = useWorkspaceStore((state) => state.setGitSelectedPath);
  const setGitCached = useWorkspaceStore((state) => state.setGitCached);
  const setGitCommitMessage = useWorkspaceStore(
    (state) => state.setGitCommitMessage
  );

  const loadGit = async () => {
    setGitLoading(threadId, true);
    try {
      if (!window.pi?.getGitState) {
        setGitState(threadId, PREVIEW_GIT_STATE);
        setGitSelectedPath(threadId, null);
        setGitError(threadId, null);
        return;
      }

      const state = await window.pi.getGitState(threadId);
      setGitState(threadId, state);
      if (!gitPanel?.selectedPath && state.files[0]) {
        setGitSelectedPath(threadId, state.files[0].path);
      }
      setGitError(threadId, null);
    } catch (error) {
      setGitError(
        threadId,
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      setGitLoading(threadId, false);
    }
  };

  useEffect(() => {
    loadGit().catch(console.error);
  }, [threadId]);

  useEffect(() => {
    const selectedPath = gitPanel?.selectedPath;
    if (!selectedPath) {
      setGitDiff(threadId, null);
      return;
    }

    if (!window.pi?.getGitDiff) {
      setGitDiff(threadId, {
        path: selectedPath,
        cached: gitPanel?.cached || false,
        diff: "",
      });
      return;
    }

    window.pi
      .getGitDiff(threadId, selectedPath, gitPanel?.cached || false)
      .then((diff) => setGitDiff(threadId, diff))
      .catch((error) =>
        setGitError(threadId, error instanceof Error ? error.message : String(error))
      );
  }, [gitPanel?.cached, gitPanel?.selectedPath, setGitDiff, setGitError, threadId]);

  const gitState = gitPanel?.state;
  const selectedPath = gitPanel?.selectedPath;
  const files = gitState?.files || [];

  const stagePath = async (path: string) => {
    if (!window.pi?.stageFiles) return;
    const nextState = await window.pi.stageFiles(threadId, [path]);
    setGitState(threadId, nextState);
  };

  const unstagePath = async (path: string) => {
    if (!window.pi?.unstageFiles) return;
    const nextState = await window.pi.unstageFiles(threadId, [path]);
    setGitState(threadId, nextState);
  };

  const commit = async () => {
    if (!gitPanel?.commitMessage.trim() || !window.pi?.commit) return;
    const nextState = await window.pi.commit(threadId, gitPanel.commitMessage.trim());
    setGitState(threadId, nextState);
    setGitCommitMessage(threadId, "");
    setGitDiff(threadId, null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-w-0 items-center gap-2">
        <select
          value={gitState?.branch || ""}
          onChange={async (event) => {
            if (!window.pi?.switchBranch) return;
            const nextState = await window.pi.switchBranch(threadId, event.target.value);
            setGitState(threadId, nextState);
          }}
          className="min-w-0 flex-1 rounded-xl border border-pi-border-muted bg-pi-bg px-3 py-2 text-sm text-pi-text outline-none"
        >
          {(gitState?.branches || []).map((branch) => (
            <option key={branch.name} value={branch.name}>
              {branch.current ? `● ${branch.name}` : branch.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => loadGit()}
          className="shrink-0 rounded-xl border border-pi-border-muted px-3 py-2 text-xs text-pi-text-muted hover:bg-pi-elevated"
        >
          Refresh
        </button>
      </div>

      <div className="mt-3 flex items-start justify-between gap-3 text-xs text-pi-text-dim">
        <span className="min-w-0 truncate">
          {gitState?.repoRoot || "No git repository detected"}
        </span>
        {gitState && (
          <span className="shrink-0">
            {gitState.stagedCount} staged / {gitState.unstagedCount} unstaged
          </span>
        )}
      </div>

      {gitPanel?.error && (
        <div className="mt-3 rounded-xl border border-pi-error/30 bg-pi-tool-error-bg px-3 py-2 text-xs text-pi-error">
          {gitPanel.error}
        </div>
      )}

      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
        <div className="max-h-[180px] overflow-y-auto rounded-2xl border border-pi-border-muted bg-pi-bg/60">
          {files.length === 0 ? (
            <div className="px-3 py-4 text-xs text-pi-text-dim">
              Working tree is clean.
            </div>
          ) : (
            files.map((file) => (
              <div
                key={file.path}
                className={`border-b border-pi-border-muted/60 p-3 last:border-b-0 ${
                  selectedPath === file.path ? "bg-pi-info" : ""
                }`}
              >
                <button
                  onClick={() => setGitSelectedPath(threadId, file.path)}
                  className="w-full text-left"
                >
                  <div className="truncate text-sm text-pi-text">{file.path}</div>
                  <div className="mt-1 text-[11px] text-pi-text-dim">
                    {file.staged ? "staged " : ""}
                    {file.unstaged ? "modified " : ""}
                    {file.untracked ? "untracked" : ""}
                  </div>
                </button>
                <div className="mt-2 flex gap-2">
                  {!file.staged && (
                    <button
                      onClick={() => stagePath(file.path)}
                      className="rounded-lg border border-pi-border-muted px-2 py-1 text-[11px] text-pi-text-muted hover:bg-pi-elevated"
                    >
                      Stage
                    </button>
                  )}
                  {file.staged && (
                    <button
                      onClick={() => unstagePath(file.path)}
                      className="rounded-lg border border-pi-border-muted px-2 py-1 text-[11px] text-pi-text-muted hover:bg-pi-elevated"
                    >
                      Unstage
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex min-h-[180px] flex-1 flex-col rounded-2xl border border-pi-border-muted bg-pi-bg/60">
          <div className="border-b border-pi-border-muted px-3 py-2">
            <div className="truncate text-xs text-pi-text-dim">
              {selectedPath || "Diff"}
            </div>
            <button
              onClick={() => setGitCached(threadId, !gitPanel?.cached)}
              className="mt-2 w-full rounded-lg border border-pi-border-muted px-2 py-1.5 text-[11px] text-pi-text-muted hover:bg-pi-elevated"
            >
              {gitPanel?.cached ? "Viewing staged" : "Viewing working tree"}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-3 py-3 font-mono text-xs leading-6">
            {gitPanel?.diff?.diff ? (
              gitPanel.diff.diff.split("\n").map((line, index) => (
                <div key={`${index}-${line}`} className={diffLineClass(line)}>
                  {line || " "}
                </div>
              ))
            ) : (
              <div className="text-pi-text-dim">No diff for the selected file.</div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-pi-border-muted bg-pi-bg/60 p-3">
        <div className="text-xs uppercase tracking-[0.18em] text-pi-text-dim">
          Commit
        </div>
        <textarea
          value={gitPanel?.commitMessage || ""}
          onChange={(event) => setGitCommitMessage(threadId, event.target.value)}
          placeholder="Write a commit message for staged changes..."
          className="mt-2 min-h-24 w-full resize-none rounded-xl border border-pi-border-muted bg-transparent px-3 py-2 text-sm text-pi-text outline-none"
        />
        <div className="mt-3 flex justify-end">
          <button
            onClick={commit}
            disabled={!gitPanel?.commitMessage.trim() || !gitState?.stagedCount}
            className="pi-btn-gradient w-full rounded-xl px-4 py-2 text-sm font-medium"
          >
            Commit Staged Changes
          </button>
        </div>
      </div>
    </div>
  );
}
