import { useEffect, useMemo, useState } from "react";
import type {
  PiCustomizationResource,
  PiCustomizationRoot,
  PiCustomizationSnapshot,
  PiPackageSummary,
} from "../../../shared/types";

type ManagerTab =
  | "packages"
  | "skills"
  | "extensions"
  | "prompts"
  | "themes"
  | "agents"
  | "updates";

const RESOURCE_TAB_CONFIG: Array<{
  id: Exclude<ManagerTab, "packages" | "updates">;
  label: string;
  empty: string;
}> = [
  { id: "skills", label: "技能", empty: "Pi 根目录中暂无技能。" },
  { id: "extensions", label: "扩展", empty: "暂无扩展。" },
  { id: "prompts", label: "提示词", empty: "暂无提示词模板。" },
  { id: "themes", label: "主题", empty: "暂无主题。" },
  { id: "agents", label: "智能体", empty: "暂无智能体文件。" },
];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
      {children}
    </div>
  );
}

async function openPath(path: string, reveal = false) {
  const result = reveal ? await window.pi.revealPath(path) : await window.pi.openPath(path);
  if (typeof result === "string" && result) {
    window.alert(result);
  }
}

function formatScope(scope: string) {
  return scope.charAt(0).toUpperCase() + scope.slice(1);
}

function formatKind(kind: string) {
  return kind === "npm" ? "npm" : kind === "git" ? "git" : "local";
}

function getPiApi() {
  if (typeof window === "undefined" || !("pi" in window)) {
    return null;
  }
  return window.pi;
}

export default function PluginsManager() {
  const piApi = getPiApi();
  const [snapshot, setSnapshot] = useState<PiCustomizationSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ManagerTab>("packages");
  const [query, setQuery] = useState("");
  const [packageSource, setPackageSource] = useState("");
  const [packageScope, setPackageScope] = useState<"user" | "project">("user");
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [selectedSkillText, setSelectedSkillText] = useState("");
  const [selectedSkillPath, setSelectedSkillPath] = useState<string | null>(null);
  const [skillDirty, setSkillDirty] = useState(false);
  const [skillLoading, setSkillLoading] = useState(false);

  const [createRoot, setCreateRoot] = useState("");
  const [createName, setCreateName] = useState("");
  const [createSlug, setCreateSlug] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!piApi) {
        setSnapshot({
          packages: [],
          resources: [],
          skillRoots: [],
          update: {
            appVersion: "preview",
            harnessDependencyVersion: null,
            installedHarnessVersion: null,
            terminalVersion: null,
            latestHarnessVersion: null,
            desktopMatchesTerminal: false,
            harnessMatchesLatest: null,
            updateInstruction: null,
            packageCount: 0,
            lastChangelogVersion: null,
          },
        });
        return;
      }

      const next = await piApi.getPiCustomization();
      setSnapshot(next);
      setCreateRoot((current) => current || next.skillRoots[0]?.path || "");
      setSelectedResourceId((current) => {
        if (current && next.resources.some((resource) => resource.id === current)) {
          return current;
        }
        return next.resources[0]?.id || null;
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const allResources = snapshot?.resources || [];
  const packages = snapshot?.packages || [];
  const deferredQuery = query.trim().toLowerCase();

  const filteredPackages = useMemo(() => {
    if (!deferredQuery) return packages;
    return packages.filter((pkg) =>
      [pkg.source, pkg.scope, pkg.kind, pkg.installedPath || ""]
        .join(" ")
        .toLowerCase()
        .includes(deferredQuery)
    );
  }, [deferredQuery, packages]);

  const filteredResources = useMemo(() => {
    const activeType = tab === "updates" || tab === "packages" ? null : tab.slice(0, -1);
    return allResources.filter((resource) => {
      if (activeType && resource.type !== activeType) {
        return false;
      }
      if (!deferredQuery) {
        return true;
      }
      return [resource.name, resource.source, resource.path, resource.description || ""]
        .join(" ")
        .toLowerCase()
        .includes(deferredQuery);
    });
  }, [allResources, deferredQuery, tab]);

  const selectedResource =
    filteredResources.find((resource) => resource.id === selectedResourceId) ||
    allResources.find((resource) => resource.id === selectedResourceId) ||
    null;

  useEffect(() => {
    if (tab === "packages" || tab === "updates") {
      return;
    }
    if (!filteredResources.some((resource) => resource.id === selectedResourceId)) {
      setSelectedResourceId(filteredResources[0]?.id || null);
    }
  }, [filteredResources, selectedResourceId, tab]);

  useEffect(() => {
    if (tab !== "skills" || !selectedResource || selectedResource.type !== "skill") {
      setSelectedSkillPath(null);
      setSelectedSkillText("");
      setSkillDirty(false);
      return;
    }

    setSkillLoading(true);
    if (!piApi) {
      setSkillLoading(false);
      return;
    }

    piApi
      .readSkillFile(selectedResource.path)
      .then((document) => {
        setSelectedSkillPath(document.path);
        setSelectedSkillText(document.content);
        setSkillDirty(false);
      })
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      })
      .finally(() => {
        setSkillLoading(false);
      });
  }, [piApi, selectedResource, tab]);

  const refresh = async () => {
    await load();
  };

  const runBusyAction = async (label: string, action: () => Promise<void>) => {
    setBusyLabel(label);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : String(actionError));
    } finally {
      setBusyLabel(null);
    }
  };

  const installPackage = async () => {
    const source = packageSource.trim();
    if (!source) {
      return;
    }
    await runBusyAction("package-install", async () => {
      if (!piApi) return;
      const next = await piApi.installPiPackage(source, packageScope);
      setSnapshot(next);
      setPackageSource("");
    });
  };

  const removePackage = async (pkg: PiPackageSummary) => {
    await runBusyAction(`package-remove:${pkg.source}`, async () => {
      if (!piApi) return;
      const next = await piApi.removePiPackage(pkg.source, pkg.scope);
      setSnapshot(next);
    });
  };

  const updatePackages = async () => {
    await runBusyAction("package-update", async () => {
      if (!piApi) return;
      const next = await piApi.updatePiPackages();
      setSnapshot(next);
    });
  };

  const syncHarness = async (version: string) => {
    await runBusyAction("harness-sync", async () => {
      if (!piApi) return;
      const next = await piApi.syncHarnessToVersion(version);
      setSnapshot(next);
    });
  };

  const saveSkill = async () => {
    if (!selectedResource || selectedResource.type !== "skill") return;
    await runBusyAction(`skill-save:${selectedResource.path}`, async () => {
      if (!piApi) return;
      const document = await piApi.saveSkillFile(selectedResource.path, selectedSkillText);
      setSelectedSkillPath(document.path);
      setSelectedSkillText(document.content);
      setSkillDirty(false);
      const next = await piApi.getPiCustomization();
      setSnapshot(next);
    });
  };

  const createSkill = async () => {
    const name = createName.trim();
    if (!name || !createRoot) {
      return;
    }
    await runBusyAction("skill-create", async () => {
      if (!piApi) return;
      const document = await piApi.createSkillFile({
        rootPath: createRoot,
        name,
        slug: createSlug.trim() || undefined,
      });
      setCreateName("");
      setCreateSlug("");
      const next = await piApi.getPiCustomization();
      setSnapshot(next);
      setSelectedResourceId(document.path);
      setTab("skills");
    });
  };

  const tabButtonClass = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-[11px] font-medium capitalize transition-colors ${
      active
        ? "pi-tab-active"
        : "text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
    }`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-pi-bg">
      <div className="no-drag border-b border-pi-border-muted/80 px-8 py-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-medium tracking-[-0.02em] text-pi-text">
              自定义 Pi
            </h1>
            <p className="pt-1 text-[13px] text-pi-text-muted">
              管理终端设置中使用的 Pi 包、技能、扩展、提示词、主题、智能体和核心更新。
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-full border border-pi-border-muted/80 bg-white/[0.02] p-0.5">
              {(["packages", "skills", "extensions", "prompts", "themes", "agents", "updates"] as ManagerTab[]).map(
                (tabId) => (
                  <button
                    key={tabId}
                    onClick={() => setTab(tabId)}
                    className={tabButtonClass(tab === tabId)}
                  >
                    {tabId}
                  </button>
                )
              )}
            </div>
            <button
              onClick={() => refresh().catch(console.error)}
              className="rounded-lg border border-pi-border-muted px-3 py-2 text-[12px] text-pi-text-muted transition-colors hover:bg-white/[0.04] hover:text-pi-text"
            >
              刷新
            </button>
          </div>
        </div>
      </div>

      <div className="no-drag flex min-h-0 flex-1 overflow-hidden">
        <aside className="flex w-[360px] shrink-0 flex-col border-r border-pi-border-muted/80 bg-pi-bg-soft">
          <div className="px-6 py-5">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                tab === "packages"
                  ? "搜索包"
                  : tab === "updates"
                    ? "筛选更新详情"
                    : `搜索${tab}`
              }
              className="w-full rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[13px] text-pi-text outline-none placeholder-pi-text-dim focus:border-pi-border-strong"
            />
          </div>

          {loading ? (
            <div className="px-6 py-3 text-sm text-pi-text-dim">正在加载自定义状态…</div>
          ) : error ? (
            <div className="px-6 py-3 text-sm text-pi-error">{error}</div>
          ) : tab === "packages" ? (
            <PackageSidebar
              packages={filteredPackages}
              packageSource={packageSource}
              packageScope={packageScope}
              setPackageSource={setPackageSource}
              setPackageScope={setPackageScope}
              busyLabel={busyLabel}
              onInstall={installPackage}
              onRemove={removePackage}
            />
          ) : tab === "updates" ? (
            <UpdateSidebar snapshot={snapshot} busyLabel={busyLabel} onUpdatePackages={updatePackages} />
          ) : (
            <ResourceSidebar
              resources={filteredResources}
              selectedResourceId={selectedResourceId}
              emptyMessage={
                RESOURCE_TAB_CONFIG.find((entry) => entry.id === tab)?.empty || "No items found."
              }
              onSelect={setSelectedResourceId}
            />
          )}
        </aside>

        <div className="pi-scroll-thin min-h-0 flex-1 overflow-y-auto px-8 py-7">
          {loading ? null : tab === "packages" ? (
            <PackagePanel packages={filteredPackages} />
          ) : tab === "updates" ? (
            <UpdatePanel
              snapshot={snapshot}
              busyLabel={busyLabel}
              onSyncHarness={syncHarness}
              onUpdatePackages={updatePackages}
            />
          ) : tab === "skills" ? (
            <SkillsPanel
              selectedResource={selectedResource}
              skillRoots={snapshot?.skillRoots || []}
              createRoot={createRoot}
              createName={createName}
              createSlug={createSlug}
              selectedSkillText={selectedSkillText}
              selectedSkillPath={selectedSkillPath}
              skillDirty={skillDirty}
              skillLoading={skillLoading}
              busyLabel={busyLabel}
              onCreateRoot={setCreateRoot}
              onCreateName={setCreateName}
              onCreateSlug={setCreateSlug}
              onCreateSkill={createSkill}
              onSkillChange={(value) => {
                setSelectedSkillText(value);
                setSkillDirty(true);
              }}
              onSaveSkill={saveSkill}
            />
          ) : tab === "themes" ? (
            <div className="mx-auto max-w-[960px] space-y-6">
              <ThemePresets />
              <ResourcePanel selectedResource={selectedResource} />
            </div>
          ) : (
            <ResourcePanel selectedResource={selectedResource} />
          )}
        </div>
      </div>
    </div>
  );
}

function PackageSidebar({
  packages,
  packageSource,
  packageScope,
  setPackageSource,
  setPackageScope,
  busyLabel,
  onInstall,
  onRemove,
}: {
  packages: PiPackageSummary[];
  packageSource: string;
  packageScope: "user" | "project";
  setPackageSource: (value: string) => void;
  setPackageScope: (value: "user" | "project") => void;
  busyLabel: string | null;
  onInstall: () => void;
  onRemove: (pkg: PiPackageSummary) => void;
}) {
  return (
    <>
      <div className="border-t border-pi-border-muted/80 px-6 py-5">
        <SectionTitle>添加包</SectionTitle>
        <div className="space-y-3">
          <input
            value={packageSource}
            onChange={(event) => setPackageSource(event.target.value)}
              placeholder="npm:@scope/pkg 或 git:github.com/user/repo"
            className="w-full rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[13px] text-pi-text outline-none placeholder-pi-text-dim focus:border-pi-border-strong"
          />
          <div className="flex gap-2">
            <select
              value={packageScope}
              onChange={(event) => setPackageScope(event.target.value as "user" | "project")}
              className="rounded-xl border border-pi-border-muted bg-pi-card px-3 py-2 text-[12px] text-pi-text outline-none"
            >
              <option value="user">用户</option>
              <option value="project">项目</option>
            </select>
            <button
              onClick={onInstall}
              disabled={!packageSource.trim() || busyLabel === "package-install"}
              className="pi-btn-gradient rounded-xl px-4 py-2 text-[12px] font-medium"
            >
              {busyLabel === "package-install" ? "安装中…" : "安装"}
            </button>
          </div>
        </div>
      </div>

      <div className="px-6 pb-2 text-[11px] text-pi-text-dim">
        {packages.length} configured package{packages.length === 1 ? "" : "s"}
      </div>

      <div className="pi-scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {packages.map((pkg) => (
          <div
            key={`${pkg.scope}:${pkg.source}`}
            className="mb-2 rounded-2xl border border-pi-border-muted/80 bg-white/[0.025] px-4 py-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-pi-text">{pkg.source}</div>
                <div className="pt-1 text-[11px] text-pi-text-dim">
                  {formatScope(pkg.scope)} · {formatKind(pkg.kind)}
                  {pkg.pinned ? " · pinned" : ""}
                </div>
                {pkg.installedPath && (
                  <div className="truncate pt-1 text-[11px] text-pi-text-dim">{pkg.installedPath}</div>
                )}
              </div>
              <button
                onClick={() => onRemove(pkg)}
                disabled={busyLabel === `package-remove:${pkg.source}`}
                className="rounded-lg border border-pi-border-muted px-3 py-1.5 text-[11px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text disabled:opacity-50"
              >
                {busyLabel === `package-remove:${pkg.source}` ? "移除中…" : "移除"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function PackagePanel({ packages }: { packages: PiPackageSummary[] }) {
  return (
    <div className="mx-auto max-w-[1040px] space-y-6">
      <section className="rounded-2xl border border-pi-border-muted bg-pi-card p-6">
        <div className="text-[22px] font-medium tracking-[-0.02em] text-pi-text">Pi 包</div>
        <p className="pt-2 text-[13px] leading-6 text-pi-text-muted">
          这映射了 Pi 的真实包层（来自 <code>pi list</code>、<code>pi install</code>、<code>pi remove</code> 和 <code>pi update</code>），而非旧的 Codex 插件模型。
        </p>
      </section>

      <div className="grid gap-4">
        {packages.map((pkg) => (
          <div
            key={`${pkg.scope}:${pkg.source}`}
            className="rounded-2xl border border-pi-border-muted bg-pi-card px-5 py-4"
          >
            <div className="text-[14px] font-medium text-pi-text">{pkg.source}</div>
            <div className="pt-2 text-[12px] text-pi-text-muted">
              {formatScope(pkg.scope)} package · {formatKind(pkg.kind)}
              {pkg.pinned ? " · pinned to a version/ref" : " · follows pi update"}
            </div>
            {pkg.installedPath && (
              <div className="pt-2 text-[11px] text-pi-text-dim break-all">{pkg.installedPath}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function UpdateSidebar({
  snapshot,
  busyLabel,
  onUpdatePackages,
}: {
  snapshot: PiCustomizationSnapshot | null;
  busyLabel: string | null;
  onUpdatePackages: () => void;
}) {
  return (
    <div className="px-6 py-5">
      <SectionTitle>快捷操作</SectionTitle>
      <div className="space-y-3">
        <button
          onClick={onUpdatePackages}
          disabled={busyLabel === "package-update"}
          className="w-full rounded-xl border border-pi-border-muted px-4 py-3 text-left text-[12px] text-pi-text-muted transition-colors hover:bg-white/[0.04] hover:text-pi-text disabled:opacity-50"
        >
          {busyLabel === "package-update" ? "更新包中…" : "运行 pi update"}
        </button>
        <div className="rounded-xl bg-white/[0.03] px-4 py-3 text-[12px] text-pi-text-dim">
          {snapshot?.update.packageCount || 0} configured package
          {(snapshot?.update.packageCount || 0) === 1 ? "" : "s"}
        </div>
      </div>
    </div>
  );
}

function UpdatePanel({
  snapshot,
  busyLabel,
  onSyncHarness,
  onUpdatePackages,
}: {
  snapshot: PiCustomizationSnapshot | null;
  busyLabel: string | null;
  onSyncHarness: (version: string) => void;
  onUpdatePackages: () => void;
}) {
  if (!snapshot) {
    return null;
  }

  const update = snapshot.update;
  return (
    <div className="mx-auto max-w-[1040px] space-y-6">
      <section className="rounded-2xl border border-pi-border-muted bg-pi-card p-6">
        <div className="text-[22px] font-medium tracking-[-0.02em] text-pi-text">更新</div>
        <p className="pt-2 text-[13px] leading-6 text-pi-text-muted">
          桌面端现在会检查终端中运行的核心版本、此应用中依赖的版本，以及最新发布的 Pi 核心版本。
        </p>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <MetricCard label="Pi 桌面应用" value={update.appVersion} subtitle="本地应用版本" />
        <MetricCard
          label="桌面核心"
          value={update.installedHarnessVersion || "未知"}
          subtitle={update.harnessDependencyVersion || "未找到依赖"}
        />
        <MetricCard label="终端 pi" value={update.terminalVersion || "不可用"} subtitle="pi --version" />
        <MetricCard
          label="最新发布的核心"
          value={update.latestHarnessVersion || "不可用"}
          subtitle="npm 仓库"
        />
      </section>

      <section className="rounded-2xl border border-pi-border-muted bg-pi-card p-6">
        <SectionTitle>状态</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          <StatusRow
            label="桌面与终端匹配"
            value={update.desktopMatchesTerminal ? "是" : "否"}
          />
          <StatusRow
            label="桌面与最新版匹配"
            value={
              update.harnessMatchesLatest == null
                ? "未知"
                : update.harnessMatchesLatest
                  ? "是"
                  : "否"
            }
          />
          <StatusRow label="已配置的 Pi 包" value={String(update.packageCount)} />
          <StatusRow
            label="最后更新日志版本"
            value={update.lastChangelogVersion || "未记录"}
          />
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          {update.terminalVersion && !update.desktopMatchesTerminal && (
            <button
              onClick={() => onSyncHarness(update.terminalVersion!)}
              disabled={busyLabel === "harness-sync"}
              className="pi-btn-gradient rounded-xl px-4 py-2 text-[12px] font-medium"
            >
              {busyLabel === "harness-sync"
                ? "同步核心中…"
                : `同步桌面到 ${update.terminalVersion}`}
            </button>
          )}
          {update.latestHarnessVersion &&
            update.latestHarnessVersion !== update.installedHarnessVersion && (
              <button
                onClick={() => onSyncHarness(update.latestHarnessVersion!)}
                disabled={busyLabel === "harness-sync"}
                className="rounded-xl border border-pi-border-muted px-4 py-2 text-[12px] text-pi-text-muted transition-colors hover:bg-white/[0.04] hover:text-pi-text disabled:opacity-50"
              >
                同步到最新版
              </button>
            )}
          <button
            onClick={onUpdatePackages}
            disabled={busyLabel === "package-update"}
            className="rounded-xl border border-pi-border-muted px-4 py-2 text-[12px] text-pi-text-muted transition-colors hover:bg-white/[0.04] hover:text-pi-text disabled:opacity-50"
          >
            {busyLabel === "package-update" ? "更新包中…" : "运行 pi update"}
          </button>
        </div>
      </section>
    </div>
  );
}

function ResourceSidebar({
  resources,
  selectedResourceId,
  emptyMessage,
  onSelect,
}: {
  resources: PiCustomizationResource[];
  selectedResourceId: string | null;
  emptyMessage: string;
  onSelect: (resourceId: string) => void;
}) {
  return (
    <>
      <div className="px-6 pb-2 text-[11px] text-pi-text-dim">
        {resources.length} visible item{resources.length === 1 ? "" : "s"}
      </div>
      <div className="pi-scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {resources.length === 0 ? (
          <div className="px-3 py-6 text-sm text-pi-text-dim">{emptyMessage}</div>
        ) : (
          resources.map((resource) => {
            const selected = resource.id === selectedResourceId;
            return (
              <button
                key={resource.id}
                onClick={() => onSelect(resource.id)}
                className={`mb-2 w-full rounded-2xl border px-4 py-3 text-left transition-colors ${
                  selected
                    ? "border-pi-border-strong bg-white/[0.05]"
                    : "border-transparent bg-transparent hover:border-pi-border-muted hover:bg-white/[0.025]"
                }`}
              >
                <div className="truncate text-[14px] font-medium text-pi-text">{resource.name}</div>
                <div className="truncate pt-1 text-[11px] text-pi-text-dim">
                  {resource.source} · {formatScope(resource.scope)}
                  {resource.editable ? " · editable" : ""}
                </div>
              </button>
            );
          })
        )}
      </div>
    </>
  );
}

function SkillsPanel({
  selectedResource,
  skillRoots,
  createRoot,
  createName,
  createSlug,
  selectedSkillText,
  selectedSkillPath,
  skillDirty,
  skillLoading,
  busyLabel,
  onCreateRoot,
  onCreateName,
  onCreateSlug,
  onCreateSkill,
  onSkillChange,
  onSaveSkill,
}: {
  selectedResource: PiCustomizationResource | null;
  skillRoots: PiCustomizationRoot[];
  createRoot: string;
  createName: string;
  createSlug: string;
  selectedSkillText: string;
  selectedSkillPath: string | null;
  skillDirty: boolean;
  skillLoading: boolean;
  busyLabel: string | null;
  onCreateRoot: (value: string) => void;
  onCreateName: (value: string) => void;
  onCreateSlug: (value: string) => void;
  onCreateSkill: () => void;
  onSkillChange: (value: string) => void;
  onSaveSkill: () => void;
}) {
  return (
    <div className="mx-auto max-w-[1120px] space-y-6">
      <section className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="rounded-2xl border border-pi-border-muted bg-pi-card p-5">
          <SectionTitle>创建技能</SectionTitle>
          <div className="space-y-3">
            <select
              value={createRoot}
              onChange={(event) => onCreateRoot(event.target.value)}
              className="w-full rounded-xl border border-pi-border-muted bg-pi-bg-soft px-3 py-2 text-[12px] text-pi-text outline-none"
            >
              {skillRoots.map((root) => (
                <option key={root.path} value={root.path}>
                  {root.label}
                </option>
              ))}
            </select>
            <input
              value={createName}
              onChange={(event) => onCreateName(event.target.value)}
              placeholder="技能名称"
              className="w-full rounded-xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[13px] text-pi-text outline-none placeholder-pi-text-dim focus:border-pi-border-strong"
            />
            <input
              value={createSlug}
              onChange={(event) => onCreateSlug(event.target.value)}
              placeholder="可选的文件夹别名"
              className="w-full rounded-xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[13px] text-pi-text outline-none placeholder-pi-text-dim focus:border-pi-border-strong"
            />
            <button
              onClick={onCreateSkill}
              disabled={!createName.trim() || !createRoot || busyLabel === "skill-create"}
              className="pi-btn-gradient w-full rounded-xl px-4 py-3 text-[12px] font-medium"
            >
              {busyLabel === "skill-create" ? "创建中…" : "创建技能"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-pi-border-muted bg-pi-card p-5">
          {selectedResource ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[20px] font-medium tracking-[-0.02em] text-pi-text">
                    {selectedResource.name}
                  </div>
                  <div className="pt-2 text-[12px] text-pi-text-muted">
                    {selectedResource.source} · {formatScope(selectedResource.scope)}
                    {selectedResource.packageSource ? ` · ${selectedResource.packageSource}` : ""}
                  </div>
                  <div className="pt-2 text-[11px] text-pi-text-dim break-all">
                    {selectedResource.path}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => openPath(selectedResource.path)}
                    className="rounded-lg border border-pi-border-muted px-3 py-2 text-[11px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
                  >
                    Open
                  </button>
                  <button
                    onClick={() => openPath(selectedResource.path, true)}
                    className="rounded-lg border border-pi-border-muted px-3 py-2 text-[11px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
                  >
                    Reveal
                  </button>
                </div>
              </div>

              {skillLoading ? (
                <div className="pt-6 text-sm text-pi-text-dim">正在加载技能内容…</div>
              ) : (
                <>
                  <textarea
                    value={selectedSkillText}
                    onChange={(event) => onSkillChange(event.target.value)}
                    readOnly={!selectedResource.editable}
                    className="mt-5 h-[520px] w-full resize-none rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-4 font-mono text-[12px] leading-6 text-pi-text outline-none"
                  />
                  <div className="flex items-center justify-between gap-3 pt-4">
                    <div className="text-[11px] text-pi-text-dim">
                      {selectedResource.editable
                        ? skillDirty
                          ? "有未保存的更改"
                          : `正在编辑 ${selectedSkillPath || selectedResource.path}`
                        : "此技能来自包或共享根目录，此处为只读。"}
                    </div>
                    {selectedResource.editable && (
                      <button
                        onClick={onSaveSkill}
                        disabled={!skillDirty || busyLabel?.startsWith("skill-save:")}
                        className="pi-btn-gradient rounded-xl px-4 py-2 text-[12px] font-medium"
                      >
                        {busyLabel?.startsWith("skill-save:") ? "保存中…" : "保存技能"}
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="text-sm text-pi-text-dim">从左侧选择一个技能来查看或编辑。</div>
          )}
        </div>
      </section>
    </div>
  );
}

function ResourcePanel({ selectedResource }: { selectedResource: PiCustomizationResource | null }) {
  if (!selectedResource) {
    return (
      <div className="mx-auto max-w-[960px] rounded-2xl border border-pi-border-muted bg-pi-card p-6 text-sm text-pi-text-dim">
        从左侧选择一个项目来查看。
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[960px] space-y-6">
      <section className="rounded-2xl border border-pi-border-muted bg-pi-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[24px] font-medium tracking-[-0.03em] text-pi-text">
              {selectedResource.name}
            </div>
            <div className="pt-2 text-[13px] text-pi-text-muted">
              {selectedResource.source} · {formatScope(selectedResource.scope)}
              {selectedResource.packageSource ? ` · ${selectedResource.packageSource}` : ""}
            </div>
            <div className="pt-3 text-[11px] text-pi-text-dim break-all">{selectedResource.path}</div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => openPath(selectedResource.path)}
              className="rounded-lg border border-pi-border-muted px-3 py-2 text-[12px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
            >
              Open
            </button>
            <button
              onClick={() => openPath(selectedResource.path, true)}
              className="rounded-lg border border-pi-border-muted px-3 py-2 text-[12px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
            >
              Reveal
            </button>
          </div>
        </div>

        {selectedResource.description && (
          <p className="pt-5 text-[14px] leading-7 text-pi-text-muted">{selectedResource.description}</p>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-2xl border border-pi-border-muted bg-pi-card px-5 py-4">
      <div className="text-[11px] uppercase tracking-[0.18em] text-pi-text-dim">{label}</div>
      <div className="pt-3 text-[22px] font-medium tracking-[-0.02em] text-pi-text">{value}</div>
      <div className="pt-2 text-[12px] text-pi-text-muted">{subtitle}</div>
    </div>
  );
}

const THEME_PRESETS: Array<{
  id: string;
  name: string;
  description: string;
  swatch: string;
}> = [
  {
    id: "aurora",
    name: "Aurora",
    description: "Cool cyan, violet, and pink washes — the default Pi palette.",
    swatch:
      "linear-gradient(135deg, #42d0ff 0%, #8b5cf6 55%, #ff7de0 100%)",
  },
  {
    id: "sunset",
    name: "Sunset",
    description: "Warm amber into magenta and violet — dusk over the hills.",
    swatch:
      "linear-gradient(135deg, #ffb26a 0%, #ff5aa0 50%, #b452ff 100%)",
  },
  {
    id: "forest",
    name: "Forest",
    description: "Teal and lime greens with a splash of sky blue.",
    swatch:
      "linear-gradient(135deg, #42d0b4 0%, #7de28a 55%, #48c4ff 100%)",
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Deep indigo and royal violet — lights out, only neon glows.",
    swatch:
      "linear-gradient(135deg, #2b60ff 0%, #5878ff 55%, #8b5cf6 100%)",
  },
];

function ThemePresets() {
  const [active, setActive] = useState<string>(() =>
    typeof window !== "undefined" ? localStorage.getItem("pi-theme") || "aurora" : "aurora"
  );

  const applyTheme = (id: string) => {
    const body = document.body;
    THEME_PRESETS.forEach((preset) => body.classList.remove(`pi-theme-${preset.id}`));
    body.classList.add(`pi-theme-${id}`);
    localStorage.setItem("pi-theme", id);
    setActive(id);
  };

  return (
    <section className="rounded-2xl border border-pi-border-muted bg-pi-card p-6">
      <div className="text-[18px] font-medium tracking-[-0.02em] text-pi-text">Color Themes</div>
      <p className="pt-1 text-[13px] leading-6 text-pi-text-muted">
        Pick the backdrop mood for the whole app. Your choice is remembered next launch.
      </p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {THEME_PRESETS.map((preset) => {
          const selected = preset.id === active;
          return (
            <button
              key={preset.id}
              onClick={() => applyTheme(preset.id)}
              className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                selected
                  ? "border-transparent bg-white/[0.04] pi-tab-active"
                  : "border-pi-border-muted bg-white/[0.02] hover:bg-white/[0.04]"
              }`}
            >
              <div
                className="h-12 w-12 shrink-0 rounded-xl"
                style={{
                  background: preset.swatch,
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.12), 0 0 18px rgba(0,0,0,0.35)",
                }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[14px] font-medium text-pi-text">
                  {preset.name}
                  {selected && (
                    <span className="text-[10px] uppercase tracking-[0.18em] text-pi-accent-subtle">
                      Active
                    </span>
                  )}
                </div>
                <div className="pt-1 text-[12px] leading-5 text-pi-text-muted">
                  {preset.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="pi-status-card rounded-xl px-4 py-3">
      <div className="text-[11px] uppercase tracking-[0.16em] text-pi-text-dim">{label}</div>
      <div className="pt-2 text-[14px] font-medium text-pi-text">{value}</div>
    </div>
  );
}
