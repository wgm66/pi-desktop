import { contextBridge, ipcRenderer } from "electron";
import {
  IPC,
  type AutomationUpsertInput,
  type CreateSkillInput,
  type CreateThreadInput,
} from "../shared/types.js";

const api = {
  getWorkspace: () => ipcRenderer.invoke(IPC.WORKSPACE_GET),
  createThread: (input: CreateThreadInput) =>
    ipcRenderer.invoke(IPC.WORKSPACE_CREATE_THREAD, input),
  createStandaloneTerminal: (cwd?: string, title?: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_CREATE_STANDALONE_TERMINAL, cwd, title),
  renameThread: (threadId: string, title: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_RENAME_THREAD, threadId, title),
  renameStandaloneTerminal: (terminalId: string, title: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_RENAME_STANDALONE_TERMINAL, terminalId, title),
  deleteThread: (threadId: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_DELETE_THREAD, threadId),
  deleteStandaloneTerminal: (terminalId: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_DELETE_STANDALONE_TERMINAL, terminalId),
  listProjects: () => ipcRenderer.invoke(IPC.WORKSPACE_LIST_PROJECTS),
  listSessions: () => ipcRenderer.invoke(IPC.WORKSPACE_LIST_SESSIONS),
  searchFiles: (cwd: string, query: string) =>
    ipcRenderer.invoke(IPC.WORKSPACE_SEARCH_FILES, cwd, query),

  prompt: (threadId: string, text: string) =>
    ipcRenderer.invoke(IPC.THREAD_PROMPT, threadId, text),
  steer: (threadId: string, text: string) =>
    ipcRenderer.invoke(IPC.THREAD_STEER, threadId, text),
  followUp: (threadId: string, text: string) =>
    ipcRenderer.invoke(IPC.THREAD_FOLLOW_UP, threadId, text),
  abort: (threadId: string) => ipcRenderer.invoke(IPC.THREAD_ABORT, threadId),
  getModels: (threadId: string) =>
    ipcRenderer.invoke(IPC.THREAD_GET_MODELS, threadId),
  setModel: (threadId: string, provider: string, modelId: string) =>
    ipcRenderer.invoke(IPC.THREAD_SET_MODEL, threadId, provider, modelId),
  setThinkingLevel: (threadId: string, level: string) =>
    ipcRenderer.invoke(IPC.THREAD_SET_THINKING_LEVEL, threadId, level),
  compact: (threadId: string, instructions?: string) =>
    ipcRenderer.invoke(IPC.THREAD_COMPACT, threadId, instructions),
  replyUserDecision: (decisionId: string, answer: string) =>
    ipcRenderer.invoke(IPC.THREAD_REPLY_DECISION, decisionId, answer),
  getSlashCommands: (threadId: string) =>
    ipcRenderer.invoke(IPC.THREAD_GET_SLASH_COMMANDS, threadId),
  rewind: (threadId: string, targetEntryId: string) =>
    ipcRenderer.invoke(IPC.THREAD_REWIND, threadId, targetEntryId),
  getSessionEntries: (threadId: string) =>
    ipcRenderer.invoke(IPC.THREAD_GET_SESSION_ENTRIES, threadId),
  getCompactionSettings: () =>
    ipcRenderer.invoke(IPC.THREAD_GET_COMPACTION_SETTINGS),
  setCompactionSettings: (settings: any) =>
    ipcRenderer.invoke(IPC.THREAD_SET_COMPACTION_SETTINGS, settings),

  ensureThreadTerminal: (threadId: string) =>
    ipcRenderer.invoke(IPC.TERMINAL_ENSURE_FOR_THREAD, threadId),
  getTerminalState: (terminalId: string) =>
    ipcRenderer.invoke(IPC.TERMINAL_GET_STATE, terminalId),
  terminalInput: (terminalId: string, data: string) =>
    ipcRenderer.invoke(IPC.TERMINAL_INPUT, terminalId, data),
  terminalResize: (terminalId: string, cols: number, rows: number) =>
    ipcRenderer.invoke(IPC.TERMINAL_RESIZE, terminalId, cols, rows),
  terminalClose: (terminalId: string) =>
    ipcRenderer.invoke(IPC.TERMINAL_CLOSE, terminalId),

  getGitState: (threadId: string) => ipcRenderer.invoke(IPC.GIT_GET_STATE, threadId),
  getGitDiff: (threadId: string, path?: string, cached = false) =>
    ipcRenderer.invoke(IPC.GIT_GET_DIFF, threadId, path, cached),
  stageFiles: (threadId: string, paths: string[]) =>
    ipcRenderer.invoke(IPC.GIT_STAGE, threadId, paths),
  unstageFiles: (threadId: string, paths: string[]) =>
    ipcRenderer.invoke(IPC.GIT_UNSTAGE, threadId, paths),
  switchBranch: (threadId: string, branch: string) =>
    ipcRenderer.invoke(IPC.GIT_SWITCH_BRANCH, threadId, branch),
  commit: (threadId: string, message: string) =>
    ipcRenderer.invoke(IPC.GIT_COMMIT, threadId, message),

  getPiCustomization: () => ipcRenderer.invoke(IPC.PI_CUSTOMIZATION_GET),
  installPiPackage: (source: string, scope: "user" | "project") =>
    ipcRenderer.invoke(IPC.PI_PACKAGE_INSTALL, source, scope),
  removePiPackage: (source: string, scope: "user" | "project") =>
    ipcRenderer.invoke(IPC.PI_PACKAGE_REMOVE, source, scope),
  updatePiPackages: (source?: string) =>
    ipcRenderer.invoke(IPC.PI_PACKAGE_UPDATE, source),
  readSkillFile: (path: string) => ipcRenderer.invoke(IPC.PI_SKILL_READ, path),
  saveSkillFile: (path: string, content: string) =>
    ipcRenderer.invoke(IPC.PI_SKILL_SAVE, path, content),
  createSkillFile: (input: CreateSkillInput) =>
    ipcRenderer.invoke(IPC.PI_SKILL_CREATE, input),
  syncHarnessToVersion: (version: string) =>
    ipcRenderer.invoke(IPC.PI_HARNESS_UPDATE, version),
  listAutomations: () => ipcRenderer.invoke(IPC.AUTOMATION_LIST),
  saveAutomation: (input: AutomationUpsertInput) =>
    ipcRenderer.invoke(IPC.AUTOMATION_SAVE, input),
  deleteAutomation: (automationId: string) =>
    ipcRenderer.invoke(IPC.AUTOMATION_DELETE, automationId),
  openPath: (path: string) => ipcRenderer.invoke(IPC.FILE_OPEN_PATH, path),
  revealPath: (path: string) => ipcRenderer.invoke(IPC.FILE_REVEAL_PATH, path),
  openFolderDialog: () => ipcRenderer.invoke(IPC.FOLDER_OPEN_DIALOG),
  getWeeklyUsage: () => ipcRenderer.invoke(IPC.WORKSPACE_GET_WEEKLY_USAGE),
  getCodexUsage: () => ipcRenderer.invoke(IPC.WORKSPACE_GET_CODEX_USAGE),

  onReady: (callback: (state: any) => void) => {
    const handler = (_event: unknown, data: any) => callback(data);
    ipcRenderer.on(IPC.READY, handler);
    return () => ipcRenderer.removeListener(IPC.READY, handler);
  },
  onError: (callback: (error: string) => void) => {
    const handler = (_event: unknown, data: string) => callback(data);
    ipcRenderer.on(IPC.ERROR, handler);
    return () => ipcRenderer.removeListener(IPC.ERROR, handler);
  },
  onWorkspaceEvent: (callback: (payload: any) => void) => {
    const handler = (_event: unknown, data: any) => callback(data);
    ipcRenderer.on(IPC.EVENT_WORKSPACE, handler);
    return () => ipcRenderer.removeListener(IPC.EVENT_WORKSPACE, handler);
  },
  onThreadEvent: (callback: (payload: any) => void) => {
    const handler = (_event: unknown, data: any) => callback(data);
    ipcRenderer.on(IPC.EVENT_THREAD, handler);
    return () => ipcRenderer.removeListener(IPC.EVENT_THREAD, handler);
  },
  onUserDecision: (callback: (payload: any) => void) => {
    const handler = (_event: unknown, data: any) => callback(data);
    ipcRenderer.on(IPC.THREAD_USER_DECISION, handler);
    return () => ipcRenderer.removeListener(IPC.THREAD_USER_DECISION, handler);
  },
  onTerminalEvent: (callback: (payload: any) => void) => {
    const handler = (_event: unknown, data: any) => callback(data);
    ipcRenderer.on(IPC.EVENT_TERMINAL, handler);
    return () => ipcRenderer.removeListener(IPC.EVENT_TERMINAL, handler);
  },
};

contextBridge.exposeInMainWorld("pi", api);

export type PiAPI = typeof api;
