import { ipcMain, shell, dialog, BrowserWindow } from "electron";
import {
  IPC,
  type AutomationUpsertInput,
  type CreateSkillInput,
  type CreateThreadInput,
} from "../shared/types.js";
import type { WorkspaceManager } from "./workspace-manager.js";
import { deleteAutomation, listAutomations, saveAutomation } from "./automations-service.js";
import { getCodexUsage } from "./codex-usage-service.js";
import {
  createSkillFile,
  getPiCustomization,
  installPiPackage,
  readSkillFile,
  removePiPackage,
  saveSkillFile,
  syncHarnessToVersion,
  updatePiPackages,
} from "./plugins-service.js";
import { resolveUserDecision } from "./ask-user-tool.js";

export function registerIpcHandlers(workspace: WorkspaceManager): void {
  ipcMain.handle(IPC.WORKSPACE_GET, () => workspace.getWorkspaceSnapshot());
  ipcMain.handle(IPC.WORKSPACE_CREATE_THREAD, async (_event, input: CreateThreadInput) => {
    return workspace.createThread(input);
  });
  ipcMain.handle(IPC.WORKSPACE_CREATE_STANDALONE_TERMINAL, async (_event, cwd?: string, title?: string) => {
    return workspace.createStandaloneTerminal(cwd, title);
  });
  ipcMain.handle(IPC.WORKSPACE_RENAME_THREAD, async (_event, threadId: string, title: string) => {
    return workspace.renameThread(threadId, title);
  });
  ipcMain.handle(
    IPC.WORKSPACE_RENAME_STANDALONE_TERMINAL,
    async (_event, terminalId: string, title: string) => {
      return workspace.renameStandaloneTerminal(terminalId, title);
    }
  );
  ipcMain.handle(IPC.WORKSPACE_DELETE_THREAD, async (_event, threadId: string) => {
    return workspace.deleteThread(threadId);
  });
  ipcMain.handle(IPC.WORKSPACE_DELETE_STANDALONE_TERMINAL, async (_event, terminalId: string) => {
    return workspace.deleteStandaloneTerminal(terminalId);
  });
  ipcMain.handle(IPC.WORKSPACE_LIST_PROJECTS, async () => workspace.listProjects());
  ipcMain.handle(IPC.WORKSPACE_LIST_SESSIONS, async () => workspace.listSessions());
  ipcMain.handle(IPC.WORKSPACE_SEARCH_FILES, (_event, cwd: string, query: string) => {
    return workspace.searchFiles(cwd, query);
  });

  ipcMain.handle(IPC.THREAD_PROMPT, async (_event, threadId: string, text: string) => {
    await workspace.prompt(threadId, text);
  });
  ipcMain.handle(IPC.THREAD_STEER, async (_event, threadId: string, text: string) => {
    await workspace.steer(threadId, text);
  });
  ipcMain.handle(IPC.THREAD_FOLLOW_UP, async (_event, threadId: string, text: string) => {
    await workspace.followUp(threadId, text);
  });
  ipcMain.handle(IPC.THREAD_ABORT, async (_event, threadId: string) => {
    await workspace.abort(threadId);
  });
  ipcMain.handle(
    IPC.THREAD_SET_MODEL,
    async (_event, threadId: string, provider: string, modelId: string) => {
      return workspace.setModel(threadId, provider, modelId);
    }
  );
  ipcMain.handle(IPC.THREAD_GET_MODELS, async (_event, threadId: string) => {
    return workspace.getModels(threadId);
  });
  ipcMain.handle(IPC.THREAD_SET_THINKING_LEVEL, (_event, threadId: string, level: string) => {
    workspace.setThinkingLevel(threadId, level);
  });
  ipcMain.handle(IPC.THREAD_COMPACT, async (_event, threadId: string, instructions?: string) => {
    return workspace.compact(threadId, instructions);
  });
  ipcMain.handle(IPC.THREAD_REPLY_DECISION, (_event, decisionId: string, answer: string) => {
    return resolveUserDecision(decisionId, answer);
  });
  ipcMain.handle(IPC.THREAD_GET_SLASH_COMMANDS, async (_event, threadId: string) => {
    return await workspace.getSlashCommands(threadId);
  });
  ipcMain.handle(IPC.THREAD_REWIND, async (_event, threadId: string, targetEntryId: string) => {
    return await workspace.rewind(threadId, targetEntryId);
  });
  ipcMain.handle(IPC.THREAD_GET_SESSION_ENTRIES, async (_event, threadId: string) => {
    return await workspace.getSessionEntries(threadId);
  });
  ipcMain.handle(IPC.THREAD_GET_COMPACTION_SETTINGS, async () => {
    return await workspace.getCompactionSettings();
  });
  ipcMain.handle(IPC.THREAD_SET_COMPACTION_SETTINGS, async (_event, settings: any) => {
    return await workspace.setCompactionSettings(settings);
  });

  ipcMain.handle(IPC.TERMINAL_ENSURE_FOR_THREAD, (_event, threadId: string) => {
    return workspace.ensureThreadTerminal(threadId);
  });
  ipcMain.handle(IPC.TERMINAL_GET_STATE, (_event, terminalId: string) => {
    return workspace.getTerminalState(terminalId);
  });
  ipcMain.handle(IPC.TERMINAL_INPUT, (_event, terminalId: string, data: string) => {
    workspace.terminalInput(terminalId, data);
  });
  ipcMain.handle(IPC.TERMINAL_RESIZE, (_event, terminalId: string, cols: number, rows: number) => {
    workspace.terminalResize(terminalId, cols, rows);
  });
  ipcMain.handle(IPC.TERMINAL_CLOSE, (_event, terminalId: string) => {
    workspace.terminalClose(terminalId);
  });

  ipcMain.handle(IPC.GIT_GET_STATE, async (_event, threadId: string) => {
    return workspace.getGitState(threadId);
  });
  ipcMain.handle(IPC.GIT_GET_DIFF, async (_event, threadId: string, path?: string, cached?: boolean) => {
    return workspace.getGitDiff(threadId, path, cached);
  });
  ipcMain.handle(IPC.GIT_STAGE, async (_event, threadId: string, paths: string[]) => {
    return workspace.stage(threadId, paths);
  });
  ipcMain.handle(IPC.GIT_UNSTAGE, async (_event, threadId: string, paths: string[]) => {
    return workspace.unstage(threadId, paths);
  });
  ipcMain.handle(IPC.GIT_SWITCH_BRANCH, async (_event, threadId: string, branch: string) => {
    return workspace.switchBranch(threadId, branch);
  });
  ipcMain.handle(IPC.GIT_COMMIT, async (_event, threadId: string, message: string) => {
    return workspace.commit(threadId, message);
  });

  ipcMain.handle(IPC.PI_CUSTOMIZATION_GET, () => getPiCustomization());
  ipcMain.handle(IPC.PI_PACKAGE_INSTALL, (_event, source: string, scope: "user" | "project") =>
    installPiPackage(source, scope)
  );
  ipcMain.handle(IPC.PI_PACKAGE_REMOVE, (_event, source: string, scope: "user" | "project") =>
    removePiPackage(source, scope)
  );
  ipcMain.handle(IPC.PI_PACKAGE_UPDATE, (_event, source?: string) => updatePiPackages(source));
  ipcMain.handle(IPC.PI_SKILL_READ, (_event, path: string) => readSkillFile(path));
  ipcMain.handle(IPC.PI_SKILL_SAVE, (_event, path: string, content: string) =>
    saveSkillFile(path, content)
  );
  ipcMain.handle(IPC.PI_SKILL_CREATE, (_event, input: CreateSkillInput) =>
    createSkillFile(input)
  );
  ipcMain.handle(IPC.PI_HARNESS_UPDATE, (_event, version: string) =>
    syncHarnessToVersion(version)
  );

  ipcMain.handle(IPC.AUTOMATION_LIST, () => listAutomations());
  ipcMain.handle(IPC.AUTOMATION_SAVE, (_event, input: AutomationUpsertInput) =>
    saveAutomation(input)
  );
  ipcMain.handle(IPC.AUTOMATION_DELETE, (_event, automationId: string) =>
    deleteAutomation(automationId)
  );

  ipcMain.handle(IPC.FILE_OPEN_PATH, async (_event, path: string) => {
    return shell.openPath(path);
  });
  ipcMain.handle(IPC.FILE_REVEAL_PATH, (_event, path: string) => {
    shell.showItemInFolder(path);
  });
  ipcMain.handle(IPC.FOLDER_OPEN_DIALOG, async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win!, {
      properties: ["openDirectory", "createDirectory"],
      title: "选择项目文件夹",
      buttonLabel: "选择文件夹",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle(IPC.WORKSPACE_GET_WEEKLY_USAGE, () => workspace.getWeeklyUsage());
  ipcMain.handle(IPC.WORKSPACE_GET_CODEX_USAGE, () => getCodexUsage());
}
