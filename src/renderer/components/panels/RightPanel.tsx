import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspaceStore } from "../../stores/workspace-store";
import type { CodexUsageSnapshot, UsageMetricLine } from "../../../shared/types";
import GitPanel from "./GitPanel";

interface Props {
  threadId: string;
}

function formatCodexUsageError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("No handler registered for")) {
    return "Codex usage is available after a full app restart. The renderer updated before the Electron main process.";
  }
  if (message.includes("handler not ready")) {
    return "Codex usage is still initializing. Try again in a moment.";
  }
  return message;
}

function formatResetTime(iso: string | null | undefined): string {
  if (!iso) return "No reset time";
  const resetMs = Date.parse(iso);
  if (!Number.isFinite(resetMs)) return "No reset time";

  const diffMs = Math.max(resetMs - Date.now(), 0);
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `Resets in ${days}d ${hours}h`;
  if (hours > 0) return `Resets in ${hours}h ${minutes}m`;
  return `Resets in ${minutes}m`;
}

function formatMetricValue(line: UsageMetricLine): string {
  if (line.type === "text") return line.value;
  if (line.type === "badge") return line.text;
  if (line.format.kind === "count") {
    const suffix = line.format.suffix ? ` ${line.format.suffix}` : "";
    return `${Math.max(line.limit - line.used, 0).toFixed(0)}${suffix} left`;
  }
  const left = Math.max(line.limit - line.used, 0);
  return `${left.toFixed(0)}% left`;
}

function UsageLineRow({ line }: { line: UsageMetricLine }) {
  if (line.type === "text") {
    return (
      <div className="flex items-start justify-between gap-3 text-[11px]">
        <span className="text-pi-text-dim">{line.label}</span>
        <span className="text-right text-pi-text">{line.value}</span>
      </div>
    );
  }

  if (line.type === "badge") {
    return (
      <div className="flex items-center justify-between gap-3 text-[11px]">
        <span className="text-pi-text-dim">{line.label}</span>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-pi-text">
          {line.text}
        </span>
      </div>
    );
  }

  const pct = line.limit > 0 ? Math.max(0, Math.min((line.used / line.limit) * 100, 100)) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-pi-text">{line.label}</span>
        <span className="tabular-nums text-pi-text-dim">{formatMetricValue(line)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="pi-progress-fill h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-[10px] tabular-nums text-pi-text-dim/60">
        {formatResetTime(line.resetsAt)}
      </div>
      {(line.detailLeft || line.detailRight) && (
        <div className="flex items-center justify-between gap-3 text-[10px] tabular-nums text-pi-text-dim/75">
          <span>{line.detailLeft || ""}</span>
          <span className="text-right">{line.detailRight || ""}</span>
        </div>
      )}
    </div>
  );
}

function CodexUsageCard({
  usage,
  loading,
}: {
  usage: CodexUsageSnapshot | null;
  loading: boolean;
}) {
  if (loading && !usage) {
    return (
      <div className="rounded-lg border border-white/[0.05] bg-white/[0.02] px-4 py-4 text-[12px] text-pi-text-dim">
        Loading Codex subscription usage...
      </div>
    );
  }

  if (!usage) {
    return null;
  }

  const progressLines = usage.lines.filter((line) => line.type === "progress");
  const otherLines = usage.lines.filter((line) => line.type !== "progress");

  return (
    <div className="space-y-4 rounded-lg border border-white/[0.05] bg-white/[0.02] px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[13px] font-medium text-pi-text">{usage.displayName}</div>
          {usage.fetchedAt && (
            <div className="pt-0.5 text-[10px] text-pi-text-dim/70">
              Updated {new Date(usage.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </div>
          )}
        </div>
        {usage.plan && (
          <div className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-pi-text">
            {usage.plan}
          </div>
        )}
      </div>

      {usage.error ? (
        <div className="rounded-md border border-pi-error/25 bg-pi-error/[0.06] px-3 py-2 text-[11px] text-pi-error">
          {usage.error}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {progressLines.map((line) => (
              <UsageLineRow key={`${line.type}-${line.label}`} line={line} />
            ))}
          </div>
          {otherLines.length > 0 && (
            <div className="space-y-2 border-t border-white/[0.05] pt-3">
              {otherLines.map((line) => (
                <UsageLineRow key={`${line.type}-${line.label}`} line={line} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const MIN_WIDTH = 240;
const MAX_WIDTH = 640;
const DEFAULT_WIDTH = 344;

export default function RightPanel({ threadId }: Props) {
  const inspectorTab = useWorkspaceStore((state) => state.inspectorTab);
  const setInspectorTab = useWorkspaceStore((state) => state.setInspectorTab);
  const thread = useWorkspaceStore((state) => state.threads[threadId]);
  const [compactInstructions, setCompactInstructions] = useState("");
  const [codexUsage, setCodexUsage] = useState<CodexUsageSnapshot | null>(null);
  const [codexUsageLoading, setCodexUsageLoading] = useState(false);
  const [compactionSettings, setCompactionSettings] = useState({ enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 });
  const [compactionSaving, setCompactionSaving] = useState(false);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const dragging = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(DEFAULT_WIDTH);

  const onDragStart = (e: React.MouseEvent) => {
    dragging.current = true;
    startX.current = e.clientX;
    startWidth.current = width;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (ev: MouseEvent) => {
      if (!dragging.current) return;
      const delta = startX.current - ev.clientX;
      setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth.current + delta)));
    };

    const onUp = () => {
      dragging.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  useEffect(() => {
    if (inspectorTab !== "activity") return;
    let cancelled = false;
    const load = () => {
      setCodexUsageLoading(true);
      const call: Promise<CodexUsageSnapshot> =
        typeof window.pi?.getCodexUsage === "function"
          ? window.pi.getCodexUsage()
          : Promise.reject(new Error("handler not ready"));
      call
        .then((data) => {
          if (!cancelled) setCodexUsage(data);
        })
        .catch((error) => {
          if (!cancelled) {
            setCodexUsage({
              providerId: "codex",
              displayName: "Codex",
              plan: null,
              fetchedAt: null,
              lines: [],
              error: formatCodexUsageError(error),
            });
          }
        })
        .finally(() => {
          if (!cancelled) setCodexUsageLoading(false);
        });
    };

    load();
    const interval = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [inspectorTab]);

  useEffect(() => {
    if (typeof window.pi?.getCompactionSettings === "function") {
      window.pi.getCompactionSettings().then(setCompactionSettings).catch(console.error);
    }
  }, []);

  const saveCompactionSettings = async () => {
    setCompactionSaving(true);
    try {
      await window.pi.setCompactionSettings(compactionSettings);
    } finally {
      setCompactionSaving(false);
    }
  };

  const toolExecutions = useMemo(
    () => Object.values(thread?.toolExecutions || {}).reverse(),
    [thread?.toolExecutions]
  );

  const lastUsage = useMemo(() => {
    const lastAssistant = [...(thread?.messages || [])].reverse().find(m => m.role === "assistant" && m.usage);
    return lastAssistant?.usage;
  }, [thread?.messages]);

  const contextWindow = 1000000;
  const usedTokens = lastUsage
    ? (lastUsage.input || 0) + (lastUsage.output || 0) + (lastUsage.cacheRead || 0) + (lastUsage.cacheWrite || 0)
    : 0;
  const contextPercent = contextWindow > 0 ? Math.min(100, (usedTokens / contextWindow) * 100) : 0;

  const toolCallsByType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const exec of toolExecutions) {
      const name = exec.toolName || "unknown";
      counts[name] = (counts[name] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [toolExecutions]);

  if (!thread) return null;

  return (
    <aside
      className="no-drag relative flex shrink-0 flex-col border-l border-pi-border-muted/80 bg-pi-bg"
      style={{ width }}
    >
      {/* Drag handle */}
      <div
        onMouseDown={onDragStart}
        className="absolute left-0 top-0 h-full w-1 cursor-col-resize hover:bg-pi-accent/30 transition-colors z-10"
      />
      <div className="flex h-11 shrink-0 items-center border-b border-pi-border-muted/80 px-7">
        <div className="inline-flex rounded-full border border-pi-border-muted/80 bg-white/[0.02] p-0.5">
          {(["activity", "git", "context"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setInspectorTab(tab)}
              className={`rounded-full px-3.5 py-1.5 text-[11px] font-medium capitalize transition-colors ${
                inspectorTab === tab
                  ? "pi-tab-active"
                  : "text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
              }`}
            >
              {tab === "activity" ? "活动" : tab === "git" ? "Git" : "上下文"}
            </button>
          ))}
        </div>
      </div>

      <div className="pi-scroll-thin flex-1 min-h-0 overflow-y-auto">
        {inspectorTab === "git" ? (
          <div className="px-8 py-7">
            <GitPanel threadId={threadId} />
          </div>
        ) : inspectorTab === "activity" ? (
          <div className="space-y-8 py-7">
            {/* Session stats */}
            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                会话
              </div>

              {/* Context usage bar */}
              <div className="mb-4">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="text-pi-text-dim">上下文用量</span>
                  <span className="text-pi-text tabular-nums">
                    {usedTokens.toLocaleString()} / {contextWindow.toLocaleString()} ({contextPercent.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-pi-bg-soft overflow-hidden">
                  <div
                    className="h-full rounded-full bg-pi-accent transition-all"
                    style={{ width: `${contextPercent}%` }}
                  />
                </div>
              </div>

              {/* Token breakdown */}
              <dl className="grid grid-cols-2 gap-y-2 text-[12px]">
                <dt className="text-pi-text-dim">输入</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {(lastUsage?.input || 0).toLocaleString()}
                </dd>
                <dt className="text-pi-text-dim">缓存读取</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {(lastUsage?.cacheRead || 0).toLocaleString()}
                </dd>
                <dt className="text-pi-text-dim">缓存写入</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {(lastUsage?.cacheWrite || 0).toLocaleString()}
                </dd>
                <dt className="text-pi-text-dim">输出</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {(lastUsage?.output || 0).toLocaleString()}
                </dd>
              </dl>
            </section>

            {/* Token breakdown by category */}
            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                调用分类
              </div>
              {toolCallsByType.length === 0 ? (
                <div className="text-[12px] text-pi-text-dim">
                  暂无工具调用
                </div>
              ) : (
                <dl className="space-y-1.5 text-[12px]">
                  {toolCallsByType.map(([name, count]) => (
                    <div key={name} className="flex items-center justify-between">
                      <dt className="text-pi-text-muted font-mono truncate">{name}</dt>
                      <dd className="text-pi-text tabular-nums pl-2">{count}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-2 text-[11px] text-pi-text-dim">
                总计: {toolExecutions.length} 次调用
              </div>
            </section>

            {/* Basic stats */}
            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                统计
              </div>
              <dl className="grid grid-cols-2 gap-y-2 text-[12px]">
                <dt className="text-pi-text-dim">消息</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {thread.stats?.totalMessages || 0}
                </dd>
                <dt className="text-pi-text-dim">令牌/秒</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  {typeof thread.tokensPerSecond === "number"
                    ? thread.tokensPerSecond.toFixed(1)
                    : "—"}
                </dd>
                <dt className="text-pi-text-dim">费用</dt>
                <dd className="pr-1 text-right text-pi-text tabular-nums">
                  ${Number(thread.stats?.cost || 0).toFixed(4)}
                </dd>
              </dl>
            </section>

            {/* Subscription usage cards */}
            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                订阅用量
              </div>
              <CodexUsageCard usage={codexUsage} loading={codexUsageLoading} />
            </section>

            {/* Tool timeline */}
            <section>
              <div className="flex items-center justify-between px-9 pb-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                  工具时间线
                </div>
                <div className="pr-1 text-[10px] text-pi-text-dim tabular-nums">
                  {toolExecutions.length}
                </div>
              </div>
              {toolExecutions.length === 0 ? (
                <div className="px-9 text-[12px] leading-6 text-pi-text-dim">
                  Pi 工作时，工具调用将显示在此处。
                </div>
              ) : (
                <ul>
                  {toolExecutions.map((execution) => (
                    <li
                      key={execution.toolCallId}
                      className="flex items-center gap-2.5 px-9 py-2 hover:bg-white/[0.02]"
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          execution.status === "done"
                            ? "bg-pi-success"
                            : execution.status === "error"
                            ? "bg-pi-error"
                            : "bg-pi-warning animate-pulse"
                        }`}
                      />
                      <span className="font-mono text-[12px] text-pi-text truncate flex-1">
                        {execution.toolName || "Missing tool name"}
                      </span>
                      <span className="pr-1 text-[10px] text-pi-text-dim">{execution.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-8 py-7">
            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                  上下文
              </div>
              <dl className="space-y-3 text-[12px]">
                <div>
                  <dt className="text-pi-text-dim mb-0.5">项目</dt>
                  <dd className="text-pi-text">{thread.projectName}</dd>
                </div>
                <div>
                  <dt className="text-pi-text-dim mb-0.5">目录</dt>
                  <dd className="break-all text-pi-text font-mono text-[11px] leading-5">
                    {thread.cwd}
                  </dd>
                </div>
                <div>
                  <dt className="text-pi-text-dim mb-0.5">会话文件</dt>
                  <dd className="break-all text-pi-text font-mono text-[11px] leading-5">
                    {thread.sessionFile || "Not persisted yet"}
                  </dd>
                </div>
                <div>
                  <dt className="text-pi-text-dim mb-0.5">推理</dt>
                  <dd className="text-pi-text capitalize">{thread.thinkingLevel}</dd>
                </div>
              </dl>
            </section>

            <section className="px-9">
              <div className="pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                Compaction
              </div>
              <p className="text-[12px] text-pi-text-muted leading-5">
                Compact older context while keeping the recent branch active.
              </p>
              <textarea
                value={compactInstructions}
                onChange={(event) => setCompactInstructions(event.target.value)}
                placeholder="Optional compaction instructions..."
                className="mt-3 min-h-24 w-full resize-none rounded-lg border border-pi-border-muted bg-pi-card px-3 py-2 text-[12px] text-pi-text outline-none focus:border-pi-border-strong"
              />
              <div className="mt-2 flex justify-end">
                <button
                  onClick={() => window.pi.compact(threadId, compactInstructions || undefined)}
                  className="rounded-md bg-white/[0.06] px-3 py-1.5 text-[12px] text-pi-text hover:bg-white/[0.1]"
                >
                  Compact thread
                </button>
              </div>

              <div className="mt-5 border-t border-pi-border-muted pt-4">
                <div className="pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
                  Auto-compaction
                </div>
                <label className="flex items-center justify-between py-1.5 text-[12px] text-pi-text">
                  <span>Enable auto-compaction</span>
                  <input
                    type="checkbox"
                    checked={compactionSettings.enabled}
                    onChange={(e) => setCompactionSettings({ ...compactionSettings, enabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-white"
                  />
                </label>
                <label className="block py-1.5 text-[12px] text-pi-text">
                  <span className="text-pi-text-muted">Reserve tokens (auto trigger threshold)</span>
                  <input
                    type="number"
                    value={compactionSettings.reserveTokens}
                    onChange={(e) => setCompactionSettings({ ...compactionSettings, reserveTokens: Number(e.target.value) })}
                    min={1024}
                    step={1024}
                    className="mt-1 w-full rounded-md border border-pi-border-muted bg-pi-card px-2 py-1 text-[12px] text-pi-text outline-none focus:border-pi-border-strong"
                  />
                </label>
                <label className="block py-1.5 text-[12px] text-pi-text">
                  <span className="text-pi-text-muted">Keep recent tokens (uncompressed tail)</span>
                  <input
                    type="number"
                    value={compactionSettings.keepRecentTokens}
                    onChange={(e) => setCompactionSettings({ ...compactionSettings, keepRecentTokens: Number(e.target.value) })}
                    min={1024}
                    step={1024}
                    className="mt-1 w-full rounded-md border border-pi-border-muted bg-pi-card px-2 py-1 text-[12px] text-pi-text outline-none focus:border-pi-border-strong"
                  />
                </label>
                <div className="mt-2 flex justify-end">
                  <button
                    onClick={saveCompactionSettings}
                    disabled={compactionSaving}
                    className="rounded-md bg-white/[0.06] px-3 py-1.5 text-[12px] text-pi-text hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    {compactionSaving ? "Saving..." : "Save settings"}
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-pi-text-dim/70">
                  Changes apply to new sessions. Restart Pi for existing sessions.
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
