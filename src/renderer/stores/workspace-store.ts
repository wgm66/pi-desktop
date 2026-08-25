import { create } from "zustand";
import type {
  GitDiff,
  GitState,
  ModelInfo,
  StandaloneTerminalSummary,
  TerminalState,
  ThreadSnapshot,
  WorkspaceSnapshot,
} from "../../shared/types";

export interface ContentBlock {
  type: "text" | "thinking" | "toolCall" | "toolResult" | "image";
  text?: string;
  thinking?: string;
  toolCallId?: string;
  toolName?: string;
  args?: any;
  result?: any;
  isError?: boolean;
  image?: {
    data?: string;
    base64?: string;
    mimeType?: string;
    url?: string;
  };
}

export interface ChatMessage {
  id: string;
  entryId?: string;
  role: "user" | "assistant" | "tool_result" | "custom";
  content: ContentBlock[];
  timestamp: number;
  model?: string;
  provider?: string;
  usage?: {
    input: number;
    output: number;
    total: number;
    cacheRead?: number;
    cacheWrite?: number;
    cost?: { total: number };
  };
  stopReason?: string;
}

export interface ToolExecution {
  toolCallId: string;
  toolName: string;
  args: any;
  status: "running" | "done" | "error";
  partialResult?: any;
  result?: any;
  isError?: boolean;
}

export interface ThreadState {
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
  messages: ChatMessage[];
  stats: any | null;
  tokensPerSecond: number | null;
  terminalId: string | null;
  createdAt: string;
  lastUpdated: string;
  toolExecutions: Record<string, ToolExecution>;
  _streamingText: string;
  _streamingThinking: string;
}

export interface TerminalRuntimeState extends TerminalState {}

interface GitPanelState {
  state: GitState | null;
  diff: GitDiff | null;
  selectedPath: string | null;
  loading: boolean;
  error: string | null;
  cached: boolean;
  commitMessage: string;
}

type InspectorTab = "activity" | "git" | "context";
type ActiveItemType = "thread" | "terminal" | null;
export type ActiveView = "chat" | "plugins" | "automations";

interface WorkspaceStore {
  ready: boolean;
  error: string | null;
  threads: Record<string, ThreadState>;
  threadOrder: string[];
  standaloneTerminals: Record<string, StandaloneTerminalSummary>;
  standaloneOrder: string[];
  terminals: Record<string, TerminalRuntimeState>;
  gitByThread: Record<string, GitPanelState>;
  activeItemType: ActiveItemType;
  activeItemId: string | null;
  activeView: ActiveView;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  bottomPanelOpen: boolean;
  inspectorTab: InspectorTab;
  newThreadDialogOpen: boolean;

  hydrateWorkspace: (workspace: WorkspaceSnapshot) => void;
  setReady: (workspace: WorkspaceSnapshot) => void;
  setError: (error: string | null) => void;
  handleThreadEvent: (threadId: string, event: any) => void;
  hydrateTerminal: (terminal: TerminalState) => void;
  handleTerminalEvent: (payload: any) => void;
  setActiveItem: (type: Exclude<ActiveItemType, null>, id: string) => void;
  setActiveView: (view: ActiveView) => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  toggleBottomPanel: () => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setNewThreadDialogOpen: (open: boolean) => void;
  addUserMessage: (threadId: string, text: string) => void;
  setThreadError: (threadId: string, error: string | null) => void;
  setThreadModel: (threadId: string, model: ModelInfo | null) => void;
  setThreadThinkingLevel: (threadId: string, level: string) => void;
  attachThreadTerminal: (threadId: string, terminalId: string) => void;
  setGitState: (threadId: string, gitState: GitState | null) => void;
  setGitDiff: (threadId: string, diff: GitDiff | null) => void;
  setGitLoading: (threadId: string, loading: boolean) => void;
  setGitError: (threadId: string, error: string | null) => void;
  setGitSelectedPath: (threadId: string, path: string | null) => void;
  setGitCached: (threadId: string, cached: boolean) => void;
  setGitCommitMessage: (threadId: string, message: string) => void;
  deleteMessage: (threadId: string, messageId: string) => void;
  rewindToMessage: (threadId: string, messageId: string) => Promise<void>;
}

function parseMessages(rawMessages: any[]): ChatMessage[] {
  return rawMessages.map((message, index) => ({
    id: message.id || `msg-${index}`,
    entryId: message.entryId || message.id || undefined,
    role: message.role === "toolResult" ? "tool_result" : message.role,
    content: (Array.isArray(message.content) ? message.content : []).map((content: any) => ({
      type: content.type,
      text: content.type === "text" ? content.text : undefined,
      thinking:
        content.type === "thinking" ? content.text || content.thinking : undefined,
      toolCallId: content.toolCallId || content.id,
      toolName: content.toolName || content.name,
      args: content.args ?? content.arguments,
      result: content.result,
      isError: content.isError,
      image: content.type === "image" ? {
        data: content.data || content.image?.data,
        base64: content.base64 || content.image?.base64,
        mimeType: content.mimeType || content.image?.mimeType,
        url: content.url || content.image?.url,
      } : undefined,
    })),
    timestamp: message.timestamp || Date.now(),
    model: message.model,
    provider: message.provider,
    usage: message.usage,
    stopReason: message.stopReason,
  }));
}

function toThreadState(snapshot: ThreadSnapshot, existing?: ThreadState): ThreadState {
  return {
    ...snapshot,
    messages: parseMessages(snapshot.messages || []),
    toolExecutions: existing?.toolExecutions || {},
    _streamingText: existing?._streamingText || "",
    _streamingThinking: existing?._streamingThinking || "",
  };
}

function ensureGitPanel(existing?: GitPanelState): GitPanelState {
  return (
    existing || {
      state: null,
      diff: null,
      selectedPath: null,
      loading: false,
      error: null,
      cached: false,
      commitMessage: "",
    }
  );
}

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  ready: false,
  error: null,
  threads: {},
  threadOrder: [],
  standaloneTerminals: {},
  standaloneOrder: [],
  terminals: {},
  gitByThread: {},
  activeItemType: null,
  activeItemId: null,
  activeView: "chat",
  sidebarOpen: true,
  inspectorOpen: true,
  bottomPanelOpen: false,
  inspectorTab: "activity",
  newThreadDialogOpen: false,

  hydrateWorkspace: (workspace) =>
    set((state) => {
      const threads: Record<string, ThreadState> = {};
      const gitByThread: Record<string, GitPanelState> = {};

      for (const snapshot of workspace.threads) {
        threads[snapshot.id] = toThreadState(snapshot, state.threads[snapshot.id]);
        gitByThread[snapshot.id] = ensureGitPanel(state.gitByThread[snapshot.id]);
      }

      const standaloneTerminals = workspace.standaloneTerminals.reduce<
        Record<string, StandaloneTerminalSummary>
      >((accumulator, terminal) => {
        accumulator[terminal.id] = terminal;
        return accumulator;
      }, {});

      const hasActiveThread =
        state.activeItemType === "thread" &&
        !!state.activeItemId &&
        !!threads[state.activeItemId];
      const hasActiveTerminal =
        state.activeItemType === "terminal" &&
        !!state.activeItemId &&
        !!standaloneTerminals[state.activeItemId];

      const activeItemType = hasActiveThread
        ? "thread"
        : hasActiveTerminal
          ? "terminal"
          : workspace.threads[0]
            ? "thread"
            : workspace.standaloneTerminals[0]
              ? "terminal"
              : null;
      const activeItemId = hasActiveThread || hasActiveTerminal
        ? state.activeItemId
        : workspace.threads[0]?.id || workspace.standaloneTerminals[0]?.id || null;

      return {
        threads,
        threadOrder: workspace.threads.map((thread) => thread.id),
        standaloneTerminals,
        standaloneOrder: workspace.standaloneTerminals.map((terminal) => terminal.id),
        gitByThread,
        activeItemType,
        activeItemId,
      };
    }),

  setReady: (workspace) => {
    get().hydrateWorkspace(workspace);
    set({ ready: true, error: null });
  },

  setError: (error) => set({ error }),

  handleThreadEvent: (threadId, event) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};

      const nextThread: ThreadState = {
        ...thread,
        toolExecutions: { ...thread.toolExecutions },
      };
      const messages = [...nextThread.messages];

      switch (event.type) {
        case "agent_start":
          nextThread.isStreaming = true;
          nextThread.error = null;
          nextThread._streamingText = "";
          nextThread._streamingThinking = "";
          break;
        case "agent_end":
          nextThread.isStreaming = false;
          break;
        case "auto_retry_start":
          if (event.errorMessage) nextThread.error = event.errorMessage;
          break;
        case "auto_retry_end":
          if (event.success) {
            nextThread.error = null;
          } else if (event.finalError) {
            nextThread.error = event.finalError;
          }
          break;
        case "message_start":
          if (event.message?.role === "assistant") {
            messages.push({
              id: `assistant-${Date.now()}`,
              role: "assistant",
              content: [],
              timestamp: Date.now(),
              model: event.message.model,
              provider: event.message.provider,
            });
            nextThread._streamingText = "";
            nextThread._streamingThinking = "";
          }
          break;
        case "message_update": {
          const subEvent = event.assistantMessageEvent;
          const last = messages[messages.length - 1];
          if (!subEvent || last?.role !== "assistant") break;

          if (subEvent.type === "text_delta" && subEvent.delta) {
            nextThread._streamingText += subEvent.delta;
            const textBlock = last.content.find((content) => content.type === "text");
            if (textBlock) {
              textBlock.text = nextThread._streamingText;
            } else {
              last.content.push({ type: "text", text: nextThread._streamingText });
            }
          }

          if (subEvent.type === "thinking_delta" && subEvent.delta) {
            nextThread._streamingThinking += subEvent.delta;
            const thinkingBlock = last.content.find(
              (content) => content.type === "thinking"
            );
            if (thinkingBlock) {
              thinkingBlock.thinking = nextThread._streamingThinking;
            } else {
              last.content.unshift({
                type: "thinking",
                thinking: nextThread._streamingThinking,
              });
            }
          }

          if (subEvent.type === "toolcall_end" && subEvent.toolCall) {
            last.content.push({
              type: "toolCall",
              toolCallId: subEvent.toolCall.toolCallId || subEvent.toolCall.id,
              toolName: subEvent.toolCall.toolName || subEvent.toolCall.name,
              args: subEvent.toolCall.args ?? subEvent.toolCall.arguments,
            });
          }
          break;
        }
        case "message_end": {
          const last = messages[messages.length - 1];
          if (last?.role === "assistant" && event.message) {
            last.usage = event.message.usage;
            last.stopReason = event.message.stopReason;
          }
          nextThread._streamingText = "";
          nextThread._streamingThinking = "";
          break;
        }
        case "tool_execution_start":
          nextThread.toolExecutions[event.toolCallId] = {
            toolCallId: event.toolCallId,
            toolName: event.toolName,
            args: event.args,
            status: "running",
          };
          break;
        case "tool_execution_update":
          if (nextThread.toolExecutions[event.toolCallId]) {
            nextThread.toolExecutions[event.toolCallId] = {
              ...nextThread.toolExecutions[event.toolCallId],
              partialResult: event.partialResult,
            };
          }
          break;
        case "tool_execution_end":
          if (nextThread.toolExecutions[event.toolCallId]) {
            nextThread.toolExecutions[event.toolCallId] = {
              ...nextThread.toolExecutions[event.toolCallId],
              status: event.isError ? "error" : "done",
              result: event.result,
              isError: event.isError,
            };
          }
          break;
        case "turn_end":
          if (event.toolResults?.length) {
            messages.push(...parseMessages(event.toolResults));
          }
          break;
        default:
          break;
      }

      nextThread.messages = messages;
      nextThread.lastUpdated = new Date().toISOString();

      return {
        threads: {
          ...state.threads,
          [threadId]: nextThread,
        },
      };
    }),

  hydrateTerminal: (terminal) =>
    set((state) => ({
      terminals: {
        ...state.terminals,
        [terminal.id]: terminal,
      },
    })),

  handleTerminalEvent: (payload) =>
    set((state) => {
      const current = state.terminals[payload.terminalId];
      if (!current) return {};

      const next = { ...current };
      if (payload.type === "data") {
        next.buffer = `${next.buffer}${payload.data || ""}`.slice(-200_000);
      }
      if (payload.type === "exit") {
        next.status = "exited";
        next.exitCode = payload.exitCode ?? null;
      }

      return {
        terminals: {
          ...state.terminals,
          [payload.terminalId]: next,
        },
      };
    }),

  setActiveItem: (type, id) =>
    set({ activeItemType: type, activeItemId: id, activeView: "chat" }),
  setActiveView: (view) => set({ activeView: view }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  toggleInspector: () =>
    set((state) => ({ inspectorOpen: !state.inspectorOpen })),
  toggleBottomPanel: () =>
    set((state) => ({ bottomPanelOpen: !state.bottomPanelOpen })),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setNewThreadDialogOpen: (open) => set({ newThreadDialogOpen: open }),

  addUserMessage: (threadId, text) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};

      return {
        threads: {
          ...state.threads,
          [threadId]: {
            ...thread,
            messages: [
              ...thread.messages,
              {
                id: `user-${Date.now()}`,
                role: "user",
                content: [{ type: "text", text }],
                timestamp: Date.now(),
              },
            ],
          },
        },
      };
    }),

  setThreadError: (threadId, error) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};
      return {
        threads: {
          ...state.threads,
          [threadId]: { ...thread, error },
        },
      };
    }),

  setThreadModel: (threadId, model) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};
      return {
        threads: {
          ...state.threads,
          [threadId]: {
            ...thread,
            currentModel: model,
          },
        },
      };
    }),

  setThreadThinkingLevel: (threadId, level) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};
      return {
        threads: {
          ...state.threads,
          [threadId]: {
            ...thread,
            thinkingLevel: level,
          },
        },
      };
    }),

  attachThreadTerminal: (threadId, terminalId) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};
      return {
        threads: {
          ...state.threads,
          [threadId]: {
            ...thread,
            terminalId,
          },
        },
      };
    }),

  setGitState: (threadId, gitState) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          state: gitState,
        },
      },
    })),

  setGitDiff: (threadId, diff) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          diff,
        },
      },
    })),

  setGitLoading: (threadId, loading) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          loading,
        },
      },
    })),

  setGitError: (threadId, error) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          error,
        },
      },
    })),

  setGitSelectedPath: (threadId, path) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          selectedPath: path,
        },
      },
    })),

  setGitCached: (threadId, cached) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          cached,
        },
      },
    })),

  setGitCommitMessage: (threadId, message) =>
    set((state) => ({
      gitByThread: {
        ...state.gitByThread,
        [threadId]: {
          ...ensureGitPanel(state.gitByThread[threadId]),
          commitMessage: message,
        },
      },
    })),

  deleteMessage: (threadId, messageId) =>
    set((state) => {
      const thread = state.threads[threadId];
      if (!thread) return {};
      const msgIndex = thread.messages.findIndex((m) => m.id === messageId);
      if (msgIndex === -1) return {};
      const deleted = thread.messages[msgIndex];
      const newMessages = thread.messages.filter((m) => m.id !== messageId);
      return {
        threads: {
          ...state.threads,
          [threadId]: {
            ...thread,
            messages: newMessages,
            error: deleted.role === "assistant" ? undefined : thread.error,
          },
        },
      };
    }),

  rewindToMessage: async (threadId, messageId) => {
    const state = get();
    const thread = state.threads[threadId];
    if (!thread) return;
    const message = thread.messages.find((m) => m.id === messageId);
    if (!message) return;
    let entryId = message.entryId;
    if (!entryId) {
      try {
        const entries = await window.pi.getSessionEntries(threadId);
        const match = entries.find((e: any) => {
          const msgText = message.content.find((c) => c.type === "text")?.text || "";
          return e.text && e.text.includes(msgText.slice(0, 50));
        });
        if (match) {
          entryId = match.entryId;
        }
      } catch {
        return;
      }
    }
    if (!entryId) return;
    try {
      await window.pi.rewind(threadId, entryId);
    } catch (err) {
      console.error("[rewindToMessage] failed:", err);
    }
  },
}));
