export const IPC = {
  READY: "workspace:ready",
  ERROR: "workspace:error",
  WORKSPACE_GET: "workspace:get",
  WORKSPACE_CREATE_THREAD: "workspace:createThread",
  WORKSPACE_CREATE_STANDALONE_TERMINAL: "workspace:createStandaloneTerminal",
  WORKSPACE_RENAME_THREAD: "workspace:renameThread",
  WORKSPACE_RENAME_STANDALONE_TERMINAL: "workspace:renameStandaloneTerminal",
  WORKSPACE_DELETE_THREAD: "workspace:deleteThread",
  WORKSPACE_DELETE_STANDALONE_TERMINAL: "workspace:deleteStandaloneTerminal",
  WORKSPACE_LIST_PROJECTS: "workspace:listProjects",
  WORKSPACE_LIST_SESSIONS: "workspace:listSessions",
  EVENT_WORKSPACE: "workspace:event",
  EVENT_THREAD: "thread:event",
  EVENT_TERMINAL: "terminal:event",

  THREAD_PROMPT: "thread:prompt",
  THREAD_STEER: "thread:steer",
  THREAD_FOLLOW_UP: "thread:followUp",
  THREAD_ABORT: "thread:abort",
  THREAD_SET_MODEL: "thread:setModel",
  THREAD_GET_MODELS: "thread:getModels",
  THREAD_SET_THINKING_LEVEL: "thread:setThinkingLevel",
  THREAD_COMPACT: "thread:compact",
  THREAD_USER_DECISION: "thread:userDecision",
  THREAD_REPLY_DECISION: "thread:replyDecision",
  THREAD_GET_SLASH_COMMANDS: "thread:getSlashCommands",
  THREAD_REWIND: "thread:rewind",
  THREAD_DELETE_MESSAGE: "thread:deleteMessage",
  THREAD_GET_SESSION_ENTRIES: "thread:getSessionEntries",
  THREAD_GET_COMPACTION_SETTINGS: "thread:getCompactionSettings",
  THREAD_SET_COMPACTION_SETTINGS: "thread:setCompactionSettings",

  TERMINAL_ENSURE_FOR_THREAD: "terminal:ensureForThread",
  TERMINAL_GET_STATE: "terminal:getState",
  TERMINAL_INPUT: "terminal:input",
  TERMINAL_RESIZE: "terminal:resize",
  TERMINAL_CLOSE: "terminal:close",

  GIT_GET_STATE: "git:getState",
  GIT_GET_DIFF: "git:getDiff",
  GIT_STAGE: "git:stage",
  GIT_UNSTAGE: "git:unstage",
  GIT_SWITCH_BRANCH: "git:switchBranch",
  GIT_COMMIT: "git:commit",

  PI_CUSTOMIZATION_GET: "piCustomization:get",
  PI_PACKAGE_INSTALL: "piCustomization:packageInstall",
  PI_PACKAGE_REMOVE: "piCustomization:packageRemove",
  PI_PACKAGE_UPDATE: "piCustomization:packageUpdate",
  PI_SKILL_READ: "piCustomization:skillRead",
  PI_SKILL_SAVE: "piCustomization:skillSave",
  PI_SKILL_CREATE: "piCustomization:skillCreate",
  PI_HARNESS_UPDATE: "piCustomization:harnessUpdate",
  AUTOMATION_LIST: "automations:list",
  AUTOMATION_SAVE: "automations:save",
  AUTOMATION_DELETE: "automations:delete",
  FILE_OPEN_PATH: "file:openPath",
  FILE_REVEAL_PATH: "file:revealPath",
  FOLDER_OPEN_DIALOG: "folder:openDialog",

  WORKSPACE_GET_WEEKLY_USAGE: "workspace:getWeeklyUsage",
  WORKSPACE_GET_CODEX_USAGE: "workspace:getCodexUsage",
  WORKSPACE_SEARCH_FILES: "workspace:searchFiles",
} as const;

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  hasAuth?: boolean;
}

export interface ModelUsageStat {
  model: string;
  provider: string;
  tokens: number;
}

export interface UsageFormat {
  kind: "percent" | "count";
  suffix?: string;
}

export interface UsageProgressLine {
  type: "progress";
  label: string;
  used: number;
  limit: number;
  format: UsageFormat;
  resetsAt?: string | null;
  periodDurationMs?: number | null;
  detailLeft?: string | null;
  detailRight?: string | null;
}

export interface UsageTextLine {
  type: "text";
  label: string;
  value: string;
  color?: string | null;
  subtitle?: string | null;
}

export interface UsageBadgeLine {
  type: "badge";
  label: string;
  text: string;
  color?: string | null;
}

export type UsageMetricLine = UsageProgressLine | UsageTextLine | UsageBadgeLine;

export interface CodexUsageSnapshot {
  providerId: "codex";
  displayName: string;
  plan: string | null;
  fetchedAt: string | null;
  lines: UsageMetricLine[];
  error: string | null;
}

export interface ProjectInfo {
  path: string;
  name: string;
}

export interface SessionListItem {
  path: string;
  name: string | undefined;
  firstMessage: string | undefined;
  cwd: string;
  created: string;
  modified: string;
}

export interface CreateThreadInput {
  cwd: string;
  sessionPath?: string;
  title?: string;
}

export interface ThreadSnapshot {
  id: string;
  title: string;
  cwd: string;
  projectName: string;
  sessionId: string | null;
  sessionName: string | null;
  sessionFile: string | null;
  isStreaming: boolean;
  currentModel: ModelInfo | null;
  thinkingLevel: string;
  error: string | null;
  messages: any[];
  stats: any | null;
  tokensPerSecond: number | null;
  terminalId: string | null;
  createdAt: string;
  lastUpdated: string;
}

export interface StandaloneTerminalSummary {
  id: string;
  title: string;
  cwd: string;
  terminalId: string;
  createdAt: string;
  lastUpdated: string;
}

export interface WorkspaceSnapshot {
  threads: ThreadSnapshot[];
  standaloneTerminals: StandaloneTerminalSummary[];
}

export interface WorkspaceEventPayload {
  workspace: WorkspaceSnapshot;
}

export interface ThreadEventPayload {
  threadId: string;
  event: any;
}

export interface TerminalState {
  id: string;
  title: string;
  cwd: string;
  buffer: string;
  status: "running" | "exited";
  exitCode: number | null;
}

export interface TerminalEventPayload {
  terminalId: string;
  type: "data" | "exit";
  data?: string;
  exitCode?: number | null;
}

export interface GitBranch {
  name: string;
  current: boolean;
}

export interface GitFileStatus {
  path: string;
  indexStatus: string;
  workingTreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
}

export interface GitState {
  repoRoot: string | null;
  branch: string | null;
  branches: GitBranch[];
  files: GitFileStatus[];
  stagedCount: number;
  unstagedCount: number;
  clean: boolean;
}

export interface GitDiff {
  path: string | null;
  cached: boolean;
  diff: string;
}

export type PiCustomizationResourceType =
  | "skill"
  | "extension"
  | "prompt"
  | "theme"
  | "agent";

export type PiCustomizationScope = "user" | "project" | "shared" | "package";

export interface PiCustomizationRoot {
  label: string;
  path: string;
  scope: PiCustomizationScope;
  editable: boolean;
}

export interface PiCustomizationResource {
  id: string;
  name: string;
  path: string;
  type: PiCustomizationResourceType;
  scope: PiCustomizationScope;
  source: string;
  packageSource: string | null;
  editable: boolean;
  description: string | null;
}

export interface PiPackageSummary {
  source: string;
  scope: "user" | "project";
  installedPath: string | null;
  kind: "npm" | "git" | "local";
  pinned: boolean;
}

export interface PiUpdateSnapshot {
  appVersion: string;
  harnessDependencyVersion: string | null;
  installedHarnessVersion: string | null;
  terminalVersion: string | null;
  latestHarnessVersion: string | null;
  desktopMatchesTerminal: boolean;
  harnessMatchesLatest: boolean | null;
  updateInstruction: string | null;
  packageCount: number;
  lastChangelogVersion: string | null;
}

export interface PiCustomizationSnapshot {
  packages: PiPackageSummary[];
  resources: PiCustomizationResource[];
  skillRoots: PiCustomizationRoot[];
  update: PiUpdateSnapshot;
}

export interface PiSkillDocument {
  path: string;
  content: string;
}

export interface CreateSkillInput {
  rootPath: string;
  name: string;
  slug?: string;
  content?: string;
}

export interface AutomationRecord {
  id: string;
  name: string;
  prompt: string;
  kind: "cron" | "heartbeat";
  status: "ACTIVE" | "PAUSED";
  rrule: string;
  destination: string | null;
  targetThreadId: string | null;
  cwds: string[];
  executionEnvironment: string | null;
  model: string | null;
  reasoningEffort: string | null;
  localEnvironmentConfigPath: string | null;
  filePath: string;
  updatedAt: string;
}

export interface AutomationUpsertInput {
  id?: string;
  name: string;
  prompt: string;
  kind: "cron" | "heartbeat";
  status: "ACTIVE" | "PAUSED";
  rrule: string;
  destination?: string | null;
  targetThreadId?: string | null;
  cwds?: string[];
  executionEnvironment?: string | null;
  model?: string | null;
  reasoningEffort?: string | null;
  localEnvironmentConfigPath?: string | null;
}
