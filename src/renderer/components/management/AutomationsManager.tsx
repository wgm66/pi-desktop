import { useEffect, useMemo, useState } from "react";
import type {
  AutomationRecord,
  AutomationUpsertInput,
  ProjectInfo,
} from "../../../shared/types";
import { useWorkspaceStore } from "../../stores/workspace-store";

type ScheduleMode = "hourly" | "weekly" | "heartbeat";
type WizardStep = 0 | 1 | 2;

const CARD_ACCENTS = [
  { text: "#7fdcff", ring: "rgba(120,220,255,0.22)", glow: "rgba(66,208,255,0.1)", tint: "rgba(66,208,255,0.09)" },
  { text: "#ffb0e4", ring: "rgba(255,140,220,0.22)", glow: "rgba(255,125,224,0.1)", tint: "rgba(255,125,224,0.09)" },
  { text: "#c4a5ff", ring: "rgba(182,142,255,0.22)", glow: "rgba(155,110,255,0.1)", tint: "rgba(155,110,255,0.09)" },
  { text: "#a6ec8e", ring: "rgba(168,230,140,0.22)", glow: "rgba(130,220,120,0.1)", tint: "rgba(130,220,120,0.09)" },
  { text: "#ffd086", ring: "rgba(244,200,120,0.22)", glow: "rgba(240,185,95,0.1)", tint: "rgba(240,185,95,0.09)" },
  { text: "#8ec4ff", ring: "rgba(120,170,255,0.22)", glow: "rgba(110,150,255,0.1)", tint: "rgba(110,150,255,0.09)" },
];

function colorAccentForIndex(index: number) {
  return CARD_ACCENTS[Math.abs(index) % CARD_ACCENTS.length];
}

interface ScheduleDraft {
  mode: ScheduleMode;
  interval: number;
  hour: number;
  minute: number;
  days: string[];
}

interface FormState {
  id?: string;
  name: string;
  prompt: string;
  kind: "cron" | "heartbeat";
  status: "ACTIVE" | "PAUSED";
  targetThreadId: string;
  cwd: string;
  model: string;
  reasoningEffort: string;
  executionEnvironment: "local" | "worktree";
  schedule: ScheduleDraft;
  filePath?: string;
}

interface AutomationTemplate {
  category: string;
  icon: string;
  title: string;
  description: string;
  name: string;
  prompt: string;
  kind: "cron" | "heartbeat";
  schedule: ScheduleDraft;
}

const WEEK_DAYS = [
  ["MO", "Mon"],
  ["TU", "Tue"],
  ["WE", "Wed"],
  ["TH", "Thu"],
  ["FR", "Fri"],
  ["SA", "Sat"],
  ["SU", "Sun"],
] as const;

const AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    category: "Status reports",
    icon: "●",
    title: "Daily standup summary",
    description: "Summarize recent git and thread activity into a quick standup note.",
    name: "Daily standup summary",
    prompt: "Summarize yesterday's git and thread activity into a concise standup update with notable changes, blockers, and likely next steps.",
    kind: "cron",
    schedule: { mode: "weekly", interval: 1, hour: 9, minute: 0, days: ["MO", "TU", "WE", "TH", "FR"] },
  },
  {
    category: "Status reports",
    icon: "●",
    title: "Weekly delivery recap",
    description: "Roll up PRs, commits, and project changes into a clean weekly update.",
    name: "Weekly delivery recap",
    prompt: "Summarize this week's PRs, code changes, and major project movement into a weekly delivery update with wins, risks, and follow-up items.",
    kind: "cron",
    schedule: { mode: "weekly", interval: 1, hour: 16, minute: 0, days: ["FR"] },
  },
  {
    category: "Release prep",
    icon: "■",
    title: "Draft release notes",
    description: "Generate release-ready notes from the latest changes in the selected workspace.",
    name: "Draft release notes",
    prompt: "Draft release notes from the latest merged changes in this workspace. Include highlights, fixes, risks, and anything that still needs manual verification.",
    kind: "cron",
    schedule: { mode: "weekly", interval: 1, hour: 10, minute: 0, days: ["TH"] },
  },
  {
    category: "Repo maintenance",
    icon: "▲",
    title: "Thread heartbeat",
    description: "Check in on a thread regularly and keep momentum moving.",
    name: "Thread heartbeat",
    prompt: "Check in on this thread, summarize the current state, identify what is blocked, and propose the next useful step to keep momentum moving.",
    kind: "heartbeat",
    schedule: { mode: "heartbeat", interval: 60, hour: 9, minute: 0, days: ["MO"] },
  },
];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-pi-text-dim/90">
      {children}
    </div>
  );
}

function defaultForm(threadId: string, cwd: string, model: string): FormState {
  return {
    name: "",
    prompt: "",
    kind: "cron",
    status: "ACTIVE",
    targetThreadId: threadId,
    cwd,
    model,
    reasoningEffort: "medium",
    executionEnvironment: "local",
    schedule: {
      mode: "weekly",
      interval: 1,
      hour: 9,
      minute: 0,
      days: ["MO"],
    },
  };
}

function cloneSchedule(schedule: ScheduleDraft): ScheduleDraft {
  return {
    ...schedule,
    days: [...schedule.days],
  };
}

function parseRRule(rrule: string, kind: "cron" | "heartbeat"): ScheduleDraft {
  if (kind === "heartbeat") {
    const minuteMatch = rrule.match(/INTERVAL=(\d+)/);
    return {
      mode: "heartbeat",
      interval: Number(minuteMatch?.[1] || 30),
      hour: 9,
      minute: 0,
      days: ["MO"],
    };
  }

  if (rrule.includes("FREQ=HOURLY")) {
    const hourlyMatch = rrule.match(/INTERVAL=(\d+)/);
    return {
      mode: "hourly",
      interval: Number(hourlyMatch?.[1] || 1),
      hour: 9,
      minute: 0,
      days: ["MO"],
    };
  }

  const dayMatch = rrule.match(/BYDAY=([A-Z,]+)/);
  const hourMatch = rrule.match(/BYHOUR=(\d+)/);
  const minuteMatch = rrule.match(/BYMINUTE=(\d+)/);

  return {
    mode: "weekly",
    interval: 1,
    hour: Number(hourMatch?.[1] || 9),
    minute: Number(minuteMatch?.[1] || 0),
    days: dayMatch?.[1]?.split(",") || ["MO"],
  };
}

function buildRRule(schedule: ScheduleDraft, kind: "cron" | "heartbeat"): string {
  if (kind === "heartbeat" || schedule.mode === "heartbeat") {
    return `FREQ=MINUTELY;INTERVAL=${Math.max(1, schedule.interval)}`;
  }

  if (schedule.mode === "hourly") {
    return `FREQ=HOURLY;INTERVAL=${Math.max(1, schedule.interval)}`;
  }

  const days = schedule.days.length > 0 ? schedule.days.join(",") : "MO";
  return `FREQ=WEEKLY;BYDAY=${days};BYHOUR=${Math.max(
    0,
    Math.min(23, schedule.hour)
  )};BYMINUTE=${Math.max(0, Math.min(59, schedule.minute))}`;
}

function describeSchedule(schedule: ScheduleDraft, kind: "cron" | "heartbeat"): string {
  if (kind === "heartbeat" || schedule.mode === "heartbeat") {
    return `Every ${Math.max(1, schedule.interval)} minute${schedule.interval === 1 ? "" : "s"}`;
  }
  if (schedule.mode === "hourly") {
    return `Every ${Math.max(1, schedule.interval)} hour${schedule.interval === 1 ? "" : "s"}`;
  }
  const dayLabels = WEEK_DAYS.filter(([day]) => schedule.days.includes(day))
    .map(([, label]) => label)
    .join(", ");
  return `${dayLabels || "Mon"} at ${String(schedule.hour).padStart(2, "0")}:${String(
    schedule.minute
  ).padStart(2, "0")}`;
}

function toForm(record: AutomationRecord | null, fallback: FormState): FormState {
  if (!record) {
    return fallback;
  }

  return {
    id: record.id,
    name: record.name,
    prompt: record.prompt,
    kind: record.kind,
    status: record.status,
    targetThreadId: record.targetThreadId || fallback.targetThreadId,
    cwd: record.cwds[0] || fallback.cwd,
    model: record.model || fallback.model,
    reasoningEffort: record.reasoningEffort || fallback.reasoningEffort,
    executionEnvironment:
      (record.executionEnvironment as "local" | "worktree" | null) ||
      fallback.executionEnvironment,
    schedule: parseRRule(record.rrule, record.kind),
    filePath: record.filePath,
  };
}

export default function AutomationsManager() {
  const threadOrder = useWorkspaceStore((state) => state.threadOrder);
  const threads = useWorkspaceStore((state) => state.threads);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [records, setRecords] = useState<AutomationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() =>
    defaultForm(
      threadOrder[0] || "",
      threads[threadOrder[0]]?.cwd || "/Users/jakeleistra/Developer/pi-desktop",
      threads[threadOrder[0]]?.currentModel?.id || "gpt-5.4"
    )
  );

  const fallbackForm = useMemo(
    () =>
      defaultForm(
        threadOrder[0] || "",
        threads[threadOrder[0]]?.cwd || projects[0]?.path || "",
        threads[threadOrder[0]]?.currentModel?.id || "gpt-5.4"
      ),
    [projects, threadOrder, threads]
  );

  const load = async () => {
    setLoading(true);
    try {
      const [nextRecords, nextProjects] = await Promise.all([
        window.pi.listAutomations(),
        window.pi.listProjects(),
      ]);
      setProjects(nextProjects);
      setRecords(nextRecords);
      if (selectedId) {
        const selected = nextRecords.find((record) => record.id === selectedId) || null;
        if (selected) {
          setForm(
            toForm(
              selected,
              defaultForm(
                threadOrder[0] || "",
                threads[threadOrder[0]]?.cwd || nextProjects[0]?.path || "",
                threads[threadOrder[0]]?.currentModel?.id || "gpt-5.4"
              )
            )
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const groupedTemplates = useMemo(() => {
    const groups = new Map<string, AutomationTemplate[]>();
    for (const template of AUTOMATION_TEMPLATES) {
      const current = groups.get(template.category) || [];
      current.push(template);
      groups.set(template.category, current);
    }
    return [...groups.entries()];
  }, []);

  const selectedRecord = useMemo(
    () => records.find((record) => record.id === selectedId) || null,
    [records, selectedId]
  );

  const openNewWizard = (template?: AutomationTemplate) => {
    const next = {
      ...fallbackForm,
      ...(template
        ? {
            name: template.name,
            prompt: template.prompt,
            kind: template.kind,
            schedule: cloneSchedule(template.schedule),
          }
        : {}),
      id: undefined,
      filePath: undefined,
    };
    setSelectedId(null);
    setForm(next);
    setWizardStep(0);
    setWizardOpen(true);
  };

  const openEditWizard = (record: AutomationRecord) => {
    setSelectedId(record.id);
    setForm(toForm(record, fallbackForm));
    setWizardStep(0);
    setWizardOpen(true);
  };

  const closeWizard = () => {
    setWizardOpen(false);
    setWizardStep(0);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload: AutomationUpsertInput = {
        id: form.id,
        name: form.name.trim() || "Untitled automation",
        prompt: form.prompt.trim(),
        kind: form.kind,
        status: form.status,
        rrule: buildRRule(form.schedule, form.kind),
        destination: form.kind === "heartbeat" ? "thread" : null,
        targetThreadId: form.kind === "heartbeat" ? form.targetThreadId || null : null,
        cwds: form.cwd ? [form.cwd] : [],
        executionEnvironment: form.kind === "cron" ? form.executionEnvironment : null,
        model: form.kind === "cron" ? form.model || null : null,
        reasoningEffort: form.kind === "cron" ? form.reasoningEffort || null : null,
      };
      const record = await window.pi.saveAutomation(payload);
      await load();
      setSelectedId(record.id);
      setForm(toForm(record, fallbackForm));
      closeWizard();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!form.id) return;
    const confirmed = window.confirm(`Delete "${form.name}"?`);
    if (!confirmed) return;
    const nextRecords = await window.pi.deleteAutomation(form.id);
    setRecords(nextRecords);
    setSelectedId(null);
    setForm(fallbackForm);
    closeWizard();
  };

  const canAdvanceFromBasics = form.name.trim().length > 0 && form.prompt.trim().length > 0;
  const canAdvanceFromSchedule =
    form.kind === "heartbeat"
      ? form.schedule.interval > 0
      : form.schedule.mode === "hourly"
        ? form.schedule.interval > 0
        : form.schedule.days.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-pi-bg">
      <div className="no-drag border-b border-pi-border-muted/80 px-8 py-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-medium tracking-[-0.02em] text-pi-text">
              Automations
            </h1>
            <p className="pt-1 text-[13px] text-pi-text-muted">
              Automate work with scheduled threads, recurring checks, and workspace routines.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => load().catch(console.error)}
              className="rounded-lg border border-pi-border-muted px-3 py-2 text-[12px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
            >
              Refresh
            </button>
            <button
              onClick={() => openNewWizard()}
              className="pi-btn-gradient rounded-full px-4 py-2 text-[12px] font-medium"
            >
              + New automation
            </button>
          </div>
        </div>
      </div>

      <div className="no-drag pi-scroll-thin min-h-0 flex-1 overflow-y-auto px-8 py-7">
        <div className="mx-auto max-w-[1080px] space-y-10">
          <section className="grid gap-8 lg:grid-cols-[220px_1fr]">
            <div className="space-y-3">
              <div className="text-[14px] font-medium text-pi-text">Categories</div>
              <div className="space-y-2 text-[13px] leading-6 text-pi-text-muted">
                {groupedTemplates.map(([category]) => (
                  <div key={category}>{category}</div>
                ))}
              </div>
            </div>

            <div className="space-y-8">
              {groupedTemplates.map(([category, templates]) => (
                <section key={category} className="space-y-3">
                  <div className="text-[22px] font-medium tracking-[-0.02em] text-pi-text">
                    {category}
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {templates.map((template, index) => {
                      const accent = colorAccentForIndex(index);
                      return (
                        <button
                          key={template.title}
                          onClick={() => openNewWizard(template)}
                          className="group relative overflow-hidden rounded-[22px] border border-pi-border-muted bg-white/[0.02] p-5 text-left transition-colors hover:border-pi-border-strong hover:bg-white/[0.05]"
                          style={{
                            boxShadow: `inset 0 0 0 1px ${accent.ring}, 0 0 22px ${accent.glow}`,
                            backgroundImage: `linear-gradient(135deg, ${accent.tint}, transparent 70%)`,
                          }}
                        >
                          <div className="pb-4" style={{ color: accent.text }}>
                            {template.icon}
                          </div>
                          <div className="text-[16px] font-medium text-pi-text">
                            {template.title}
                          </div>
                          <div className="pt-3 text-[13px] leading-6 text-pi-text-muted">
                            {template.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[20px] font-medium tracking-[-0.02em] text-pi-text">
                Existing automations
              </div>
              <div className="text-[12px] text-pi-text-dim">
                {records.length} automation{records.length === 1 ? "" : "s"}
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-pi-border-muted bg-pi-card p-6 text-sm text-pi-text-dim">
                Loading automations…
              </div>
            ) : records.length === 0 ? (
              <div className="rounded-2xl border border-pi-border-muted bg-pi-card p-6 text-sm text-pi-text-dim">
                No automations yet. Start from a template or create a new one.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {records.map((record, index) => {
                  const accent = colorAccentForIndex(index);
                  const statusColors =
                    record.status === "ACTIVE"
                      ? { text: "#7de2a2", border: "rgba(125,226,162,0.4)", bg: "rgba(44,90,60,0.28)" }
                      : { text: "#f6c76a", border: "rgba(246,199,106,0.4)", bg: "rgba(90,70,28,0.3)" };
                  return (
                    <button
                      key={record.id}
                      onClick={() => openEditWizard(record)}
                      className="rounded-[22px] border border-pi-border-muted bg-pi-card p-5 text-left transition-colors hover:border-pi-border-strong hover:bg-white/[0.04]"
                      style={{
                        boxShadow: `inset 0 0 0 1px ${accent.ring}, 0 0 22px ${accent.glow}`,
                        backgroundImage: `linear-gradient(135deg, ${accent.tint}, transparent 70%)`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-[16px] font-medium text-pi-text">
                            {record.name}
                          </div>
                          <div className="pt-1 text-[12px] text-pi-text-dim">
                            {record.kind === "heartbeat" ? "Thread heartbeat" : "Scheduled job"}
                          </div>
                        </div>
                        <span
                          className="rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[0.08em]"
                          style={{
                            color: statusColors.text,
                            border: `1px solid ${statusColors.border}`,
                            background: statusColors.bg,
                          }}
                        >
                          {record.status.toLowerCase()}
                        </span>
                      </div>
                      <div className="line-clamp-3 pt-4 text-[13px] leading-6 text-pi-text-muted">
                        {record.prompt}
                      </div>
                      <div className="pt-4 text-[12px] text-pi-text-dim">
                        {describeSchedule(parseRRule(record.rrule, record.kind), record.kind)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {wizardOpen && (
        <div className="no-drag absolute inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm px-6">
          <div className="flex h-[min(760px,88vh)] w-full max-w-[960px] flex-col overflow-hidden rounded-[30px] border border-pi-border-muted bg-pi-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-pi-border-muted/80 px-7 py-5">
              <div>
                <div className="text-[20px] font-medium tracking-[-0.02em] text-pi-text">
                  {form.id ? "Edit automation" : "New automation"}
                </div>
                <div className="pt-1 text-[13px] text-pi-text-muted">
                  Build it step by step so the setup stays clean and readable.
                </div>
              </div>
              <button
                onClick={closeWizard}
                className="rounded-lg border border-pi-border-muted px-3 py-2 text-[12px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
              >
                Close
              </button>
            </div>

            <div className="border-b border-pi-border-muted/80 px-7 py-4">
              <div className="flex gap-2">
                {["Basics", "Schedule", "Target"]?.map((label, index) => {
                  const active = wizardStep === index;
                  return (
                    <button
                      key={label}
                      onClick={() => {
                        if (index === 0) setWizardStep(0);
                        if (index === 1 && canAdvanceFromBasics) setWizardStep(1);
                        if (index === 2 && canAdvanceFromBasics && canAdvanceFromSchedule) {
                          setWizardStep(2);
                        }
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "pi-tab-active"
                          : "border border-pi-border-muted text-pi-text-dim hover:bg-white/[0.04] hover:text-pi-text"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="no-drag pi-scroll-thin min-h-0 overflow-y-auto px-7 py-6">
                {wizardStep === 0 ? (
                  <div className="space-y-6">
                    <div>
                      <div className="text-[24px] font-medium tracking-[-0.03em] text-pi-text">
                        Name the automation
                      </div>
                      <div className="pt-2 text-[13px] leading-6 text-pi-text-muted">
                        Start with the job itself: what it should do, and how you want it described in the app.
                      </div>
                    </div>

                    <label className="block space-y-2">
                      <SectionTitle>Name</SectionTitle>
                      <input
                        value={form.name}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, name: event.target.value }))
                        }
                        placeholder="Weekly release prep"
                        className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none focus:border-pi-border-strong"
                      />
                    </label>

                    <label className="block space-y-2">
                      <SectionTitle>Task Prompt</SectionTitle>
                      <textarea
                        value={form.prompt}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, prompt: event.target.value }))
                        }
                        placeholder="Describe exactly what this automation should do."
                        className="min-h-[240px] w-full rounded-[22px] border border-pi-border-muted bg-pi-bg-soft px-4 py-4 text-[14px] leading-6 text-pi-text outline-none focus:border-pi-border-strong"
                      />
                    </label>
                  </div>
                ) : wizardStep === 1 ? (
                  <div className="space-y-6">
                    <div>
                      <div className="text-[24px] font-medium tracking-[-0.03em] text-pi-text">
                        Choose when it runs
                      </div>
                      <div className="pt-2 text-[13px] leading-6 text-pi-text-muted">
                        Keep the schedule simple. You can use recurring thread heartbeats or regular scheduled jobs.
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <button
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            kind: "cron",
                            schedule: {
                              ...current.schedule,
                              mode:
                                current.schedule.mode === "heartbeat"
                                  ? "weekly"
                                  : current.schedule.mode,
                            },
                          }))
                        }
                        className={`rounded-[22px] border p-5 text-left transition-colors ${
                          form.kind === "cron"
                            ? "border-pi-accent bg-pi-accent/12"
                            : "border-pi-border-muted bg-white/[0.03] hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="text-[16px] font-medium text-pi-text">Scheduled job</div>
                        <div className="pt-2 text-[13px] leading-6 text-pi-text-muted">
                          Run on a recurring schedule for a workspace or project.
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            kind: "heartbeat",
                            schedule: { ...current.schedule, mode: "heartbeat" },
                          }))
                        }
                        className={`rounded-[22px] border p-5 text-left transition-colors ${
                          form.kind === "heartbeat"
                            ? "border-pi-accent bg-pi-accent/12"
                            : "border-pi-border-muted bg-white/[0.03] hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="text-[16px] font-medium text-pi-text">Thread heartbeat</div>
                        <div className="pt-2 text-[13px] leading-6 text-pi-text-muted">
                          Revisit a live thread and keep it moving forward automatically.
                        </div>
                      </button>
                    </div>

                    {form.kind === "heartbeat" ? (
                      <label className="block space-y-2">
                        <SectionTitle>Heartbeat interval</SectionTitle>
                        <div className="rounded-[22px] border border-pi-border-muted bg-pi-bg-soft p-5">
                          <div className="flex items-center gap-3">
                            <div className="text-[13px] text-pi-text-muted">Every</div>
                            <input
                              type="number"
                              min={1}
                              max={720}
                              value={form.schedule.interval}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  schedule: {
                                    ...current.schedule,
                                    mode: "heartbeat",
                                    interval: Number(event.target.value || 30),
                                  },
                                }))
                              }
                              className="w-28 rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[14px] text-pi-text outline-none"
                            />
                            <div className="text-[13px] text-pi-text-muted">minutes</div>
                          </div>
                        </div>
                      </label>
                    ) : (
                      <div className="space-y-5 rounded-[22px] border border-pi-border-muted bg-pi-bg-soft p-5">
                        <label className="block space-y-2">
                          <SectionTitle>Schedule type</SectionTitle>
                          <select
                            value={form.schedule.mode}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                schedule: {
                                  ...current.schedule,
                                  mode: event.target.value as "hourly" | "weekly",
                                },
                              }))
                            }
                            className="w-full rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[14px] text-pi-text outline-none"
                          >
                            <option value="weekly">Weekly</option>
                            <option value="hourly">Hourly</option>
                          </select>
                        </label>

                        {form.schedule.mode === "hourly" ? (
                          <label className="block space-y-2">
                            <SectionTitle>Repeat every</SectionTitle>
                            <div className="flex items-center gap-3">
                              <input
                                type="number"
                                min={1}
                                max={168}
                                value={form.schedule.interval}
                                onChange={(event) =>
                                  setForm((current) => ({
                                    ...current,
                                    schedule: {
                                      ...current.schedule,
                                      interval: Number(event.target.value || 1),
                                    },
                                  }))
                                }
                                className="w-28 rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[14px] text-pi-text outline-none"
                              />
                              <div className="text-[13px] text-pi-text-muted">hours</div>
                            </div>
                          </label>
                        ) : (
                          <>
                            <div className="space-y-2">
                              <SectionTitle>Run on</SectionTitle>
                              <div className="grid grid-cols-4 gap-2">
                                {WEEK_DAYS.map(([value, label]) => {
                                  const selected = form.schedule.days.includes(value);
                                  return (
                                    <button
                                      key={value}
                                      onClick={() =>
                                        setForm((current) => ({
                                          ...current,
                                          schedule: {
                                            ...current.schedule,
                                            days: selected
                                              ? current.schedule.days.filter((day) => day !== value)
                                              : [...current.schedule.days, value],
                                          },
                                        }))
                                      }
                                      className={`rounded-xl border px-3 py-2 text-[12px] transition-colors ${
                                        selected
                                          ? "border-pi-accent bg-pi-accent/12 text-pi-accent"
                                          : "border-pi-border-muted text-pi-text-muted hover:bg-white/[0.03]"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="grid gap-3 md:grid-cols-2">
                              <label className="block space-y-2">
                                <SectionTitle>Hour</SectionTitle>
                                <input
                                  type="number"
                                  min={0}
                                  max={23}
                                  value={form.schedule.hour}
                                  onChange={(event) =>
                                    setForm((current) => ({
                                      ...current,
                                      schedule: {
                                        ...current.schedule,
                                        hour: Number(event.target.value || 9),
                                      },
                                    }))
                                  }
                                  className="w-full rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[14px] text-pi-text outline-none"
                                />
                              </label>
                              <label className="block space-y-2">
                                <SectionTitle>Minute</SectionTitle>
                                <input
                                  type="number"
                                  min={0}
                                  max={59}
                                  value={form.schedule.minute}
                                  onChange={(event) =>
                                    setForm((current) => ({
                                      ...current,
                                      schedule: {
                                        ...current.schedule,
                                        minute: Number(event.target.value || 0),
                                      },
                                    }))
                                  }
                                  className="w-full rounded-xl border border-pi-border-muted bg-pi-card px-4 py-3 text-[14px] text-pi-text outline-none"
                                />
                              </label>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div>
                      <div className="text-[24px] font-medium tracking-[-0.03em] text-pi-text">
                        Choose where it runs
                      </div>
                      <div className="pt-2 text-[13px] leading-6 text-pi-text-muted">
                        Finish the setup with the target thread or workspace and the model settings.
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      {form.kind === "heartbeat" ? (
                        <label className="block space-y-2">
                          <SectionTitle>Thread</SectionTitle>
                          <select
                            value={form.targetThreadId}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                targetThreadId: event.target.value,
                              }))
                            }
                            className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                          >
                            {threadOrder.map((threadId) => (
                              <option key={threadId} value={threadId}>
                                {threads[threadId]?.title || threadId}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label className="block space-y-2">
                          <SectionTitle>Workspace</SectionTitle>
                          <select
                            value={form.cwd}
                            onChange={(event) =>
                              setForm((current) => ({ ...current, cwd: event.target.value }))
                            }
                            className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                          >
                            {projects.map((project) => (
                              <option key={project.path} value={project.path}>
                                {project.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <label className="block space-y-2">
                        <SectionTitle>Status</SectionTitle>
                        <select
                          value={form.status}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              status: event.target.value as FormState["status"],
                            }))
                          }
                          className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                        >
                          <option value="ACTIVE">Active</option>
                          <option value="PAUSED">Paused</option>
                        </select>
                      </label>
                    </div>

                    {form.kind === "cron" && (
                      <div className="grid gap-4 md:grid-cols-3">
                        <label className="block space-y-2">
                          <SectionTitle>Model</SectionTitle>
                          <input
                            value={form.model}
                            onChange={(event) =>
                              setForm((current) => ({ ...current, model: event.target.value }))
                            }
                            className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                          />
                        </label>
                        <label className="block space-y-2">
                          <SectionTitle>Reasoning</SectionTitle>
                          <select
                            value={form.reasoningEffort}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                reasoningEffort: event.target.value,
                              }))
                            }
                            className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                          >
                            <option value="minimal">Minimal</option>
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                            <option value="xhigh">Extra High</option>
                          </select>
                        </label>
                        <label className="block space-y-2">
                          <SectionTitle>Execution</SectionTitle>
                          <select
                            value={form.executionEnvironment}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                executionEnvironment: event.target.value as "local" | "worktree",
                              }))
                            }
                            className="w-full rounded-2xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[14px] text-pi-text outline-none"
                          >
                            <option value="local">Local</option>
                            <option value="worktree">Worktree</option>
                          </select>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <aside className="border-l border-pi-border-muted/80 bg-pi-bg-soft px-6 py-6">
                <div className="space-y-6">
                  <div>
                    <SectionTitle>Summary</SectionTitle>
                    <div className="rounded-[22px] border border-pi-border-muted bg-pi-card p-5">
                      <div className="text-[18px] font-medium text-pi-text">
                        {form.name || "Untitled automation"}
                      </div>
                      <div className="pt-3 text-[13px] leading-6 text-pi-text-muted">
                        {form.prompt || "Describe the work this automation should do."}
                      </div>
                    </div>
                  </div>

                  <div>
                    <SectionTitle>Run cadence</SectionTitle>
                    <div className="rounded-[22px] border border-pi-border-muted bg-pi-card p-5 text-[13px] leading-6 text-pi-text-muted">
                      {describeSchedule(form.schedule, form.kind)}
                    </div>
                  </div>

                  <div>
                    <SectionTitle>Destination</SectionTitle>
                    <div className="rounded-[22px] border border-pi-border-muted bg-pi-card p-5 text-[13px] leading-6 text-pi-text-muted">
                      {form.kind === "heartbeat"
                        ? threads[form.targetThreadId]?.title || "Thread not selected"
                        : form.cwd || "Workspace not selected"}
                    </div>
                  </div>

                  {(selectedRecord?.filePath || form.filePath) && (
                    <div>
                      <SectionTitle>Automation file</SectionTitle>
                      <div className="rounded-[22px] border border-pi-border-muted bg-pi-card p-5">
                        <div className="break-all text-[12px] leading-5 text-pi-text-dim">
                          {selectedRecord?.filePath || form.filePath}
                        </div>
                        <div className="flex gap-2 pt-4">
                          <button
                            onClick={() =>
                              window.pi.revealPath(selectedRecord?.filePath || form.filePath || "")
                            }
                            className="rounded-md border border-pi-border-muted px-2.5 py-1.5 text-[11px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
                          >
                            Reveal
                          </button>
                          {form.id && (
                            <button
                              onClick={() => remove().catch(console.error)}
                              className="rounded-md border border-pi-border-muted px-2.5 py-1.5 text-[11px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            </div>

            <div className="flex items-center justify-between border-t border-pi-border-muted/80 px-7 py-5">
              <button
                onClick={() => {
                  if (wizardStep === 0) {
                    closeWizard();
                    return;
                  }
                  setWizardStep((current) => Math.max(0, (current - 1) as WizardStep));
                }}
                className="rounded-lg border border-pi-border-muted px-4 py-2 text-[12px] text-pi-text-muted hover:bg-white/[0.04] hover:text-pi-text"
              >
                {wizardStep === 0 ? "Cancel" : "Back"}
              </button>

              {wizardStep < 2 ? (
                <button
                  onClick={() => {
                    if (wizardStep === 0 && canAdvanceFromBasics) {
                      setWizardStep(1);
                    }
                    if (wizardStep === 1 && canAdvanceFromSchedule) {
                      setWizardStep(2);
                    }
                  }}
                  disabled={
                    (wizardStep === 0 && !canAdvanceFromBasics) ||
                    (wizardStep === 1 && !canAdvanceFromSchedule)
                  }
                  className="rounded-lg bg-white px-4 py-2 text-[12px] font-medium text-black hover:bg-white/90 disabled:opacity-40"
                >
                  Next
                </button>
              ) : (
                <button
                  onClick={() => save().catch(console.error)}
                  disabled={saving}
                  className="pi-btn-gradient rounded-lg px-4 py-2 text-[12px] font-medium"
                >
                  {saving ? "Saving…" : form.id ? "Save changes" : "Create automation"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
