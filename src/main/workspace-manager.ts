import {
  createAgentSession,
  getAgentDir,
  type AgentSession,
  type AgentSessionEvent,
  SessionManager,
  type SessionInfo,
} from "@earendil-works/pi-coding-agent";
import { createAskUserTool, resolveUserDecision } from "./ask-user-tool.js";
import { app, BrowserWindow } from "electron";
import { spawn as spawnChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";
import { readShellPath } from "./shell-resolver";
import {
  IPC,
  type CreateThreadInput,
  type GitDiff,
  type GitState,
  type ModelInfo,
  type ModelUsageStat,
  type ProjectInfo,
  type SessionListItem,
  type StandaloneTerminalSummary,
  type TerminalEventPayload,
  type TerminalState,
  type ThreadEventPayload,
  type ThreadSnapshot,
  type WorkspaceSnapshot,
} from "../shared/types.js";
import {
  commitChanges,
  getGitDiff,
  getGitState,
  stageFiles,
  switchBranch,
  unstageFiles,
} from "./git-service.js";

interface StoredWorkspaceThread {
  id: string;
  cwd: string;
  title: string;
  sessionFile: string | null;
}

interface StoredStandaloneTerminal {
  id: string;
  title: string;
  cwd: string;
}

interface StoredWorkspaceManifest {
  threads: StoredWorkspaceThread[];
  standaloneTerminals: StoredStandaloneTerminal[];
}

interface ThreadController {
  id: string;
  title: string;
  cwd: string;
  createdAt: string;
  lastUpdated: string;
  session: AgentSession;
  unsubscribe: (() => void) | null;
  error: string | null;
  terminalId: string | null;
  tokensPerSecond: number | null;
  streamStartedAt: number | null;
}

interface TerminalController {
  id: string;
  title: string;
  cwd: string;
  runtime: TerminalRuntime;
  buffer: string;
  status: "running" | "exited";
  exitCode: number | null;
}

interface TerminalRuntime {
  mode: "pty" | "fallback";
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
  onData: (listener: (data: string) => void) => void;
  onExit: (listener: (event: { exitCode: number | null }) => void) => void;
}

const MAX_TERMINAL_BUFFER = 200_000;
const AGENT_MODELS_PATH = join(getAgentDir(), "models.json");
const AGENT_SETTINGS_PATH = join(getAgentDir(), "settings.json");

// Local copy of pi's builtin slash commands (not exported from package main entry)
// Full list from pi v0.84.2 + oh-my-pi docs (https://aieguu.github.io/omp-docs-cn/guide/slash-commands)
// + 15 plugin-registered commands from oh-my-pi, pi-web-access, pi-context, pi-acm.
// Plugin commands are also fetched at runtime via getRegisteredCommands(),
// promptTemplates, getSkills(), and manual prompts scan.
const BUILTIN_SLASH_COMMANDS: ReadonlyArray<{ name: string; description: string }> = [
  // --- pi built-in: session management ---
  { name: "settings", description: "打开设置菜单" },
  { name: "model", description: "打开模型选择器；选择角色和 Provider" },
  { name: "scoped-models", description: "启用/禁用模型用于 Ctrl+P 切换" },
  { name: "session", description: "显示会话信息或删除当前会话" },
  { name: "new", description: "开始新会话" },
  { name: "drop", description: "删除当前会话并开始新会话" },
  { name: "rename", description: "重命名当前会话" },
  { name: "move", description: "将会话移动到其他工作目录" },
  { name: "resume", description: "打开会话选择器恢复其他会话" },
  { name: "tree", description: "导航会话树（切换分支）" },
  { name: "branch", description: "从某条历史消息创建分支（同文件，新叶节点）" },
  { name: "fork", description: "从某条历史消息分叉到新文件" },
  { name: "clone", description: "复制当前会话" },
  { name: "compact", description: "手动压缩会话上下文" },
  { name: "handoff", description: "写结构化总结并结束当前轮次" },
  { name: "btw", description: "临时旁路问题，不污染记录" },
  { name: "retry", description: "重试上一次失败的 Agent 轮次" },
  { name: "background", description: "分离 UI 并继续在后台运行" },
  { name: "export", description: "将会话导出为 HTML" },
  { name: "dump", description: "将会话记录复制到剪贴板" },
  { name: "share", description: "将会话上传为私密 GitHub Gist" },
  { name: "copy", description: "复制最后的 AI 消息/代码块/命令" },
  { name: "import", description: "导入并恢复会话" },
  { name: "name", description: "设置会话名称" },
  { name: "fast", description: "切换 OpenAI 服务层快速模式 (on/off/status)" },
  { name: "loop", description: "切换循环模式（每次 yield 后自动重新提交）" },
  { name: "force", description: "强制下一轮使用指定工具" },
  { name: "browser", description: "切换浏览器 headless/visible 模式" },
  { name: "plan", description: "切换 Plan 模式；Agent 先起草计划再执行" },
  { name: "mcp", description: "管理 MCP 服务器 (add/list/remove/test/enable/disable...)" },
  { name: "ssh", description: "管理 SSH 主机 (add/list/remove)" },
  { name: "memory", description: "查看/清除/重建记忆 (view/clear/rebuild)" },
  { name: "marketplace", description: "管理 Marketplace 源和插件 (add/remove/install/uninstall...)" },
  { name: "plugins", description: "查看和管理已安装的插件 (list/enable/disable)" },
  { name: "reload-plugins", description: "重新加载 Skill、命令、Hook、工具、Agent 和 MCP" },
  { name: "usage", description: "Provider 用量和速率限制余量" },
  { name: "context", description: "当前轮次的 Token 预算分解" },
  { name: "jobs", description: "异步后台任务状态" },
  { name: "tools", description: "当前对 Agent 可见的工具" },
  { name: "extensions", description: "打开 Extension 控制中心仪表盘" },
  { name: "agents", description: "打开 Agent 控制中心仪表盘" },
  { name: "debug", description: "打开调试工具选择器" },
  { name: "changelog", description: "显示变更日志" },
  { name: "hotkeys", description: "显示所有快捷键" },
  { name: "trust", description: "保存项目信任决策" },
  { name: "login", description: "OAuth 登录 Provider" },
  { name: "logout", description: "撤销 Provider 授权" },
  { name: "exit", description: "退出交互模式" },
  { name: "quit", description: "退出 Pi Desktop" },
  { name: "reload", description: "重新加载扩展和资源" },
  { name: "goal", description: "持久化自主目标 (set/show/pause/resume/drop/budget)" },
  { name: "todo", description: "查看/编辑待办列表 (edit/copy/export/import/append/start/done/drop/rm)" },
  // --- oh-my-pi plugin (2) ---
  { name: "oh-my-pi-doctor", description: "Diagnose oh-my-pi installation health — config validity, loaded agents, skills, categories" },
  { name: "oh-my-pi-reload", description: "Hot-reload oh-my-pi config without restarting Pi" },
  // --- pi-web-access plugin (4) ---
  { name: "websearch", description: "Open web search curator" },
  { name: "curator", description: "Toggle or configure the search curator workflow" },
  { name: "google-account", description: "Show the active Google account for Gemini Web" },
  // --- pi-context plugin (1) ---
  { name: "acm", description: "Enable agentic context management for the current session" },
  // --- pi-acm plugin (7) ---
  { name: "acm-map", description: "Show ACM context map (token usage per message)" },
  { name: "acm-pin", description: "Pin a message as inception (survives all compactions): /acm-pin <entry-id>" },
  { name: "acm-unpin", description: "Remove inception mark from a message: /acm-unpin <entry-id>" },
  { name: "acm-prune", description: "Mark a message for removal from LLM context: /acm-prune <entry-id>" },
  { name: "acm-mark", description: "Set message priority (0-10): /acm-mark <entry-id> <priority>" },
  { name: "acm-hunt", description: "Show top token consumers: /acm-hunt [limit]" },
  { name: "acm-diagnose", description: "Check session health: structural issues + tool pairing stats" },
];

interface AgentModelsConfig {
  providers?: Record<
    string,
    {
      models?: Array<{
        id?: string;
      }>;
    }
  >;
}

interface ConfiguredModelRef {
  provider: string;
  id: string;
}

interface AgentSettingsConfig {
  defaultProvider?: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export class WorkspaceManager {
  private window: BrowserWindow | null = null;
  private threads = new Map<string, ThreadController>();
  private threadOrder: string[] = [];
  private standaloneTerminals = new Map<string, StandaloneTerminalSummary>();
  private standaloneOrder: string[] = [];
  private terminals = new Map<string, TerminalController>();
  private manifestPath = join(app.getPath("userData"), "workspace.json");
  private decisionCallbacks = new Map<string, (event: any) => void>();

  async initialize(window: BrowserWindow): Promise<void> {
    this.window = window;

    const manifest = this.readManifest();

    if (manifest.threads.length === 0) {
      await this.createThread(
        {
          cwd: process.cwd(),
          title: basename(process.cwd()),
        },
        false
      );
    } else {
      for (const stored of manifest.threads) {
        await this.createThread(
          {
            cwd: stored.cwd,
            title: stored.title,
            sessionPath: stored.sessionFile || undefined,
          },
          false,
          stored.id
        );
      }
    }

    for (const storedTerminal of manifest.standaloneTerminals) {
      this.createStandaloneTerminal(storedTerminal.cwd, storedTerminal.title, false, storedTerminal.id);
    }

    this.send(IPC.READY, this.getWorkspaceSnapshot());
  }

  getWorkspaceSnapshot(): WorkspaceSnapshot {
    return {
      threads: this.threadOrder
        .map((id) => this.threads.get(id))
        .filter((thread): thread is ThreadController => Boolean(thread))
        .map((thread) => this.serializeThread(thread)),
      standaloneTerminals: this.standaloneOrder
        .map((id) => this.standaloneTerminals.get(id))
        .filter((terminal): terminal is StandaloneTerminalSummary => Boolean(terminal)),
    };
  }

  async createThread(
    input: CreateThreadInput,
    emit = true,
    existingId?: string
  ): Promise<WorkspaceSnapshot> {
    const id = existingId || makeId("thread");
    const sessionManager = input.sessionPath
      ? SessionManager.open(input.sessionPath)
      : SessionManager.create(input.cwd);

    const threadId = id;
    const askUserTool = createAskUserTool(threadId, (decisionEvent) => {
      this.send(IPC.THREAD_USER_DECISION, decisionEvent);
    });

    const result = await createAgentSession({
      cwd: input.cwd,
      sessionManager,
      thinkingLevel: "xhigh",
      customTools: [askUserTool],
    });

    const title =
      input.title ||
      result.session.sessionName ||
      basename(input.cwd) ||
      "Untitled Thread";
    const now = new Date().toISOString();
    const controller: ThreadController = {
      id,
      title,
      cwd: input.cwd,
      createdAt: now,
      lastUpdated: now,
      session: result.session,
      unsubscribe: null,
      error: null,
      terminalId: null,
      tokensPerSecond: null,
      streamStartedAt: null,
    };

    controller.unsubscribe = result.session.subscribe((event: AgentSessionEvent) => {
      controller.lastUpdated = new Date().toISOString();
      if (event.type === "agent_start") {
        controller.error = null;
        controller.streamStartedAt = Date.now();
      }
      if (event.type === "message_end" && event.message?.role === "assistant") {
        if (controller.streamStartedAt && event.message.usage) {
          const totalTokens =
            event.message.usage.input +
            event.message.usage.output +
            event.message.usage.cacheRead +
            event.message.usage.cacheWrite;
          const elapsedSeconds = Math.max(
            (Date.now() - controller.streamStartedAt) / 1000,
            0.1
          );
          controller.tokensPerSecond = Number(
            (totalTokens / elapsedSeconds).toFixed(1)
          );
        }
        controller.streamStartedAt = null;
      }
      if (event.type === "agent_end") {
        controller.streamStartedAt = null;
      }
      const payload: ThreadEventPayload = {
        threadId: controller.id,
        event: this.serializeEvent(event),
      };
      this.send(IPC.EVENT_THREAD, payload);
    });

    this.threads.set(id, controller);
    if (!this.threadOrder.includes(id)) {
      this.threadOrder.unshift(id);
    }
    this.persistManifest();
    if (emit) {
      this.emitWorkspaceUpdate();
    }
    return this.getWorkspaceSnapshot();
  }

  async prompt(threadId: string, text: string): Promise<void> {
    await this.getThread(threadId).session.prompt(text);
  }

  async steer(threadId: string, text: string): Promise<void> {
    await this.getThread(threadId).session.steer(text);
  }

  async followUp(threadId: string, text: string): Promise<void> {
    await this.getThread(threadId).session.followUp(text);
  }

  async abort(threadId: string): Promise<void> {
    await this.getThread(threadId).session.abort();
  }

  async setModel(
    threadId: string,
    provider: string,
    modelId: string
  ): Promise<ModelInfo | null> {
    const thread = this.getThread(threadId);
    const modelRuntime = thread.session.modelRuntime;
    const model = modelRuntime.getModel(provider, modelId);
    if (!model) return null;

    await thread.session.setModel(model);
    thread.lastUpdated = new Date().toISOString();
    this.emitWorkspaceUpdate();
    return {
      id: model.id,
      name: model.name,
      provider: model.provider,
    };
  }

  async getModels(threadId: string): Promise<ModelInfo[]> {
    try {
      const thread = this.getThread(threadId);
      const modelRuntime = thread.session.modelRuntime;
      
      if (!modelRuntime || typeof modelRuntime.getAvailableSnapshot !== "function") {
        console.error("[getModels] modelRuntime or getAvailableSnapshot unavailable, falling back to configured models only");
        const configuredModels = this.readConfiguredModels();
        return configuredModels.map((m) => ({ id: m.id, name: m.id, provider: m.provider }));
      }
      
      const available = modelRuntime.getAvailableSnapshot();
      console.log(`[getModels] Available snapshot: ${available.length} models`);
      
      // If no models available via auth (e.g. auth not yet checked), fall back to configured models from models.json
      if (available.length === 0) {
        console.log("[getModels] No models in snapshot, using configured models from models.json");
        const configuredModels = this.readConfiguredModels();
        return configuredModels.map((m) => ({ id: m.id, name: m.id, provider: m.provider }));
      }
      
      const configuredModels = this.readConfiguredModels();
    const availableByKey = new Map(
      available.map((model) => [`${model.provider}/${model.id}`, model] as const)
    );
    const visibleProviders = new Set<string>();
    const defaultProvider = this.readDefaultProvider();

    if (defaultProvider) {
      visibleProviders.add(defaultProvider);
    }

    if (thread.session.model?.provider) {
      visibleProviders.add(thread.session.model.provider);
    }

    const ordered: typeof available = [];
    const seenKeys = new Set<string>();

    const pushModel = (model: (typeof available)[number] | undefined) => {
      if (!model) return;
      const key = `${model.provider}/${model.id}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      ordered.push(model);
    };

    for (const provider of visibleProviders) {
      for (const model of available) {
        if (model.provider === provider) {
          pushModel(model);
        }
      }
    }

    for (const configuredModel of configuredModels) {
      pushModel(
        availableByKey.get(`${configuredModel.provider}/${configuredModel.id}`)
      );
    }

    // Fall through: include any remaining authenticated models not already listed
    for (const model of available) {
      pushModel(model);
    }

    return ordered.map((model) => ({
      id: model.id,
      name: model.name,
      provider: model.provider,
    }));
    } catch (error) {
      console.error("[getModels] Error:", error);
      const configuredModels = this.readConfiguredModels();
      return configuredModels.map((m) => ({ id: m.id, name: m.id, provider: m.provider }));
    }
  }

  async deleteThread(threadId: string): Promise<WorkspaceSnapshot> {
    const thread = this.getThread(threadId);
    thread.unsubscribe?.();
    thread.session.dispose();

    if (thread.terminalId) {
      const terminal = this.terminals.get(thread.terminalId);
      if (terminal) {
        terminal.runtime.kill();
        this.terminals.delete(thread.terminalId);
      }
    }

    this.threads.delete(threadId);
    this.threadOrder = this.threadOrder.filter((id) => id !== threadId);
    this.emitWorkspaceUpdate();
    return this.getWorkspaceSnapshot();
  }

  async renameThread(threadId: string, title: string): Promise<WorkspaceSnapshot> {
    const thread = this.getThread(threadId);
    thread.title = title.trim() || thread.title;
    thread.lastUpdated = new Date().toISOString();
    this.emitWorkspaceUpdate();
    return this.getWorkspaceSnapshot();
  }

  setThinkingLevel(threadId: string, level: string): void {
    try {
      const thread = this.getThread(threadId);
      const validLevels = ["off", "minimal", "low", "medium", "high", "xhigh"];
      const safeLevel = validLevels.includes(level) ? level as "off" | "minimal" | "low" | "medium" | "high" | "xhigh" : "xhigh";
      thread.session.setThinkingLevel(safeLevel);
      thread.lastUpdated = new Date().toISOString();
      this.emitWorkspaceUpdate();
    } catch (error) {
      console.error("[setThinkingLevel] Error:", error);
    }
  }

  async compact(threadId: string, instructions?: string): Promise<any> {
    const thread = this.getThread(threadId);
    try {
      const result = await thread.session.compact(instructions);
      this.emitWorkspaceUpdate();
      return result;
    } catch (err) {
      const msg = String(err);
      if (msg.includes("Nothing to compact") || msg.includes("session too small") || msg.includes("Already compacted")) {
        console.log("[compact] Native compact skipped —", msg, "— falling back to prompt-based summary");
        const summaryPrompt = instructions
          ? `Please summarize the entire conversation so far concisely. Focus on: ${instructions}. This summary will serve as a context compression reference.`
          : `Please summarize the entire conversation so far concisely. Include key decisions, file changes, and pending tasks. This summary will serve as a context compression reference.`;
        try {
          await thread.session.prompt(summaryPrompt);
          this.emitWorkspaceUpdate();
          return { summarized: true, method: "prompt_fallback", reason: msg };
        } catch (fallbackErr) {
          console.error("[compact] Fallback summary also failed:", fallbackErr);
          return { skipped: true, reason: msg, fallbackError: String(fallbackErr) };
        }
      }
      throw err;
    }
  }

  async rewind(threadId: string, targetEntryId: string): Promise<void> {
    const thread = this.getThread(threadId);
    try {
      const result = await thread.session.navigateTree(targetEntryId);
      thread.lastUpdated = new Date().toISOString();
      this.emitWorkspaceUpdate();
      return result;
    } catch (err) {
      console.error(`[rewind] navigateTree failed: ${String(err)}`);
      throw err;
    }
  }

  async getSessionEntries(threadId: string): Promise<Array<{ entryId: string; role: string; text: string }>> {
    const thread = this.getThread(threadId);
    try {
      const userMessages = thread.session.getUserMessagesForForking();
      return userMessages;
    } catch (err) {
      console.error(`[getSessionEntries] failed: ${String(err)}`);
      return [];
    }
  }

  async getSlashCommands(threadId: string): Promise<Array<{ name: string; description: string }>> {
    const builtin = BUILTIN_SLASH_COMMANDS.map((cmd) => ({
      name: cmd.name,
      description: cmd.description,
    }));
    
    const fetchPluginCommands = (): Array<{ name: string; description: string }> => {
      const result: Array<{ name: string; description: string }> = [];
      try {
        const thread = this.getThread(threadId);
        // 1. Extension-registered commands
        const runner = thread.session.extensionRunner;
        if (runner && typeof runner.getRegisteredCommands === "function") {
          const pluginCommands = runner.getRegisteredCommands();
          console.log(`[getSlashCommands] getRegisteredCommands returned ${pluginCommands.length} commands`);
          for (const cmd of pluginCommands) {
            const name = cmd.invocationName || cmd.name;
            if (!builtin.find((b) => b.name === name)) {
              result.push({ name, description: cmd.description || "" });
            }
          }
        }
      // 2. Prompt templates (oh-my-pi: doctor, reload, setup, status)
      const promptTemplates = thread.session.promptTemplates;
      if (promptTemplates && Array.isArray(promptTemplates)) {
        console.log(`[getSlashCommands] promptTemplates returned ${promptTemplates.length} templates`);
        for (const tmpl of promptTemplates) {
          if (!builtin.find((b) => b.name === tmpl.name) && !result.find((r) => r.name === tmpl.name)) {
            result.push({ name: tmpl.name, description: tmpl.description || "" });
          }
        }
      }
      // 2b. Fallback: scan npm package prompts directories manually
      // (packages with pi manifest may not auto-discover prompts)
      try {
        const npmDir = join(getAgentDir(), "npm", "node_modules");
        if (existsSync(npmDir)) {
          for (const pkg of readdirSync(npmDir)) {
            if (pkg.startsWith(".")) continue;
            const pkgPath = join(npmDir, pkg);
            let promptsDir: string | null = null;
            try {
              if (statSync(pkgPath).isDirectory()) {
                if (pkg.startsWith("@")) {
                  for (const scoped of readdirSync(pkgPath)) {
                    const p = join(pkgPath, scoped, "prompts");
                    if (existsSync(p)) { promptsDir = p; break; }
                  }
                } else {
                  const p = join(pkgPath, "prompts");
                  if (existsSync(p)) promptsDir = p;
                }
              }
            } catch {}
            if (promptsDir) {
              for (const file of readdirSync(promptsDir)) {
                if (!file.endsWith(".md")) continue;
                const cmdName = file.replace(/\.md$/, "");
                if (!builtin.find((b) => b.name === cmdName) && !result.find((r) => r.name === cmdName)) {
                  result.push({ name: cmdName, description: `Prompt from ${pkg}` });
                }
              }
            }
          }
        }
      } catch {}
        // 3. Skills
        const resourceLoader = thread.session.resourceLoader;
        if (resourceLoader && typeof resourceLoader.getSkills === "function") {
          try {
            const skillsResult = resourceLoader.getSkills();
            if (skillsResult && skillsResult.skills) {
              console.log(`[getSlashCommands] skills returned ${skillsResult.skills.length} skills`);
              for (const skill of skillsResult.skills) {
                const skillName = skill.name || skill.frontmatter?.name || "";
                if (skillName && !result.find((r) => r.name === `skill:${skillName}`)) {
                  result.push({ name: `skill:${skillName}`, description: skill.frontmatter?.description || skillName });
                }
              }
            }
          } catch {}
        }
      } catch (error) {
        console.error("[getSlashCommands] Error:", error);
      }
      return result;
    };

    // Try immediately
    let pluginCmds = fetchPluginCommands();
    
    // If no plugin commands, wait 2s and retry (extensions may still be loading)
    if (pluginCmds.length === 0) {
      console.log("[getSlashCommands] No plugin commands found, waiting 2s and retrying...");
      await new Promise(resolve => setTimeout(resolve, 2000));
      pluginCmds = fetchPluginCommands();
    }
    
    // If still no plugin commands, wait 3s more and retry
    if (pluginCmds.length === 0) {
      console.log("[getSlashCommands] Still no plugin commands, waiting 3s more...");
      await new Promise(resolve => setTimeout(resolve, 3000));
      pluginCmds = fetchPluginCommands();
    }

    const all = [...builtin, ...pluginCmds];
    console.log(`[getSlashCommands] Total: ${all.length} commands (${builtin.length} builtin + ${pluginCmds.length} plugin)`);
    return all.sort((a, b) => a.name.localeCompare(b.name));
  }

  searchFiles(cwd: string, query: string): Array<{ path: string; name: string }> {
    const results: Array<{ path: string; name: string }> = [];
    if (!cwd || !existsSync(cwd)) return results;
    const lowerQuery = (query || "").toLowerCase();
    const maxResults = 10;
    const maxDepth = 5;
    const ignoreDirs = new Set(["node_modules", ".git", "dist", "out", ".next", "__pycache__", ".cache"]);

    const walk = (dir: string, depth: number) => {
      if (results.length >= maxResults || depth > maxDepth) return;
      try {
        const entries = readdirSync(dir);
        for (const entry of entries) {
          if (results.length >= maxResults) return;
          if (entry.startsWith(".")) continue;
          const fullPath = join(dir, entry);
          try {
            const stat = statSync(fullPath);
            if (stat.isDirectory()) {
              if (!ignoreDirs.has(entry)) {
                walk(fullPath, depth + 1);
              }
            } else if (!lowerQuery || entry.toLowerCase().includes(lowerQuery) || fullPath.toLowerCase().includes(lowerQuery)) {
              results.push({ path: fullPath, name: entry });
            }
          } catch {}
        }
      } catch {}
    };

    walk(cwd, 0);
    return results;
  }

  async listProjects(): Promise<ProjectInfo[]> {
    const home = homedir();
    const candidateDirs = [
      join(home, "Developer"),
      join(home, "Projects"),
      join(home, "Code"),
      join(home, "Documents"),
      join(home, "Desktop"),
      "G:\\pi agent",
      "F:\\pi agent",
    ];
    const projects: ProjectInfo[] = [];
    const seen = new Set<string>();

    for (const dir of candidateDirs) {
      if (!existsSync(dir)) continue;
      try {
        for (const name of readdirSync(dir)) {
          if (name.startsWith(".")) continue;
          const path = join(dir, name);
          try {
            const key = path.toLowerCase();
            if (seen.has(key)) continue;
            if (statSync(path).isDirectory()) {
              seen.add(key);
              projects.push({ path, name });
            }
          } catch {
            // ignore broken entries
          }
        }
      } catch {
        // ignore unreadable dirs
      }
    }

    const cwd = process.cwd();
    if (!seen.has(cwd.toLowerCase())) {
      projects.unshift({
        path: cwd,
        name: basename(cwd),
      });
    }

    return projects;
  }

  async listSessions(): Promise<SessionListItem[]> {
    const sessions = await SessionManager.listAll().catch(() => []);
    return sessions.map((session) => ({
      path: session.path,
      name: session.name,
      firstMessage: session.firstMessage,
      cwd: session.cwd,
      created: session.created,
      modified: session.modified,
    }));
  }

  async getWeeklyUsage(): Promise<ModelUsageStat[]> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    let sessions: SessionInfo[];
    try {
      sessions = await SessionManager.listAll();
    } catch {
      return [];
    }

    const buckets: Record<string, { tokens: number; model: string; provider: string }> = {};

    for (const session of sessions) {
      if (session.modified < sevenDaysAgo) continue;
      try {
        const content = readFileSync(session.path, "utf-8");
        for (const line of content.split("\n")) {
          if (!line.trim()) continue;
          try {
            const entry = JSON.parse(line);
            if (
              entry.type === "message" &&
              entry.message?.role === "assistant" &&
              entry.message?.usage &&
              entry.message?.model &&
              entry.message?.provider
            ) {
              const { model, provider, usage } = entry.message;
              const tokens =
                (usage.input || 0) +
                (usage.output || 0) +
                (usage.cacheRead || 0) +
                (usage.cacheWrite || 0);
              if (tokens > 0) {
                const key = `${provider}/${model}`;
                if (!buckets[key]) buckets[key] = { tokens: 0, model, provider };
                buckets[key].tokens += tokens;
              }
            }
          } catch {
            // skip malformed JSON lines
          }
        }
      } catch {
        // skip unreadable files
      }
    }

    return Object.values(buckets).sort((a, b) => b.tokens - a.tokens);
  }

  async ensureThreadTerminal(threadId: string): Promise<TerminalState> {
    const thread = this.getThread(threadId);
    if (!thread.terminalId) {
      const terminalId = makeId("term");
      thread.terminalId = terminalId;
      this.terminals.set(
        terminalId,
        await this.createTerminalController(
          terminalId,
          `${basename(thread.cwd) || thread.title} Terminal`,
          thread.cwd
        )
      );
      this.emitWorkspaceUpdate();
    }
    return this.getTerminalState(thread.terminalId);
  }

  async createStandaloneTerminal(
    cwd = homedir(),
    title?: string,
    emit = true,
    existingId?: string
  ): Promise<WorkspaceSnapshot> {
    const id = existingId || makeId("terminal");
    const terminalId = id;
    const summary: StandaloneTerminalSummary = {
      id,
      title: title || `${basename(cwd) || "Home"} Shell`,
      cwd,
      terminalId,
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
    };

    this.terminals.set(
      terminalId,
      await this.createTerminalController(terminalId, summary.title, cwd)
    );
    this.standaloneTerminals.set(id, summary);
    if (!this.standaloneOrder.includes(id)) {
      this.standaloneOrder.unshift(id);
    }
    this.persistManifest();
    if (emit) {
      this.emitWorkspaceUpdate();
    }
    return this.getWorkspaceSnapshot();
  }

  async deleteStandaloneTerminal(standaloneId: string): Promise<WorkspaceSnapshot> {
    const standalone = this.standaloneTerminals.get(standaloneId);
    if (!standalone) {
      throw new Error(`Unknown standalone terminal: ${standaloneId}`);
    }

    this.terminalClose(standalone.terminalId);
    return this.getWorkspaceSnapshot();
  }

  async renameStandaloneTerminal(
    standaloneId: string,
    title: string
  ): Promise<WorkspaceSnapshot> {
    const standalone = this.standaloneTerminals.get(standaloneId);
    if (!standalone) {
      throw new Error(`Unknown standalone terminal: ${standaloneId}`);
    }

    const nextTitle = title.trim() || standalone.title;
    standalone.title = nextTitle;
    standalone.lastUpdated = new Date().toISOString();

    const terminal = this.terminals.get(standalone.terminalId);
    if (terminal) {
      terminal.title = nextTitle;
    }

    this.emitWorkspaceUpdate();
    return this.getWorkspaceSnapshot();
  }

  getTerminalState(terminalId: string): TerminalState {
    const terminal = this.getTerminal(terminalId);
    return {
      id: terminal.id,
      title: terminal.title,
      cwd: terminal.cwd,
      buffer: terminal.buffer,
      status: terminal.status,
      exitCode: terminal.exitCode,
    };
  }

  terminalInput(terminalId: string, data: string): void {
    this.getTerminal(terminalId).runtime.write(data);
  }

  terminalResize(terminalId: string, cols: number, rows: number): void {
    if (cols <= 0 || rows <= 0) return;
    this.getTerminal(terminalId).runtime.resize(cols, rows);
  }

  terminalClose(terminalId: string): void {
    const terminal = this.getTerminal(terminalId);
    terminal.runtime.kill();
    this.terminals.delete(terminalId);

    const standalone = [...this.standaloneTerminals.values()].find(
      (item) => item.terminalId === terminalId
    );
    if (standalone) {
      this.standaloneTerminals.delete(standalone.id);
      this.standaloneOrder = this.standaloneOrder.filter((id) => id !== standalone.id);
      this.persistManifest();
      this.emitWorkspaceUpdate();
    }
  }

  async getGitState(threadId: string): Promise<GitState> {
    return getGitState(this.getThread(threadId).cwd);
  }

  async getGitDiff(
    threadId: string,
    path?: string,
    cached = false
  ): Promise<GitDiff> {
    return getGitDiff(this.getThread(threadId).cwd, path, cached);
  }

  async stage(threadId: string, paths: string[]): Promise<GitState> {
    await stageFiles(this.getThread(threadId).cwd, paths);
    return this.getGitState(threadId);
  }

  async unstage(threadId: string, paths: string[]): Promise<GitState> {
    await unstageFiles(this.getThread(threadId).cwd, paths);
    return this.getGitState(threadId);
  }

  async switchBranch(threadId: string, branch: string): Promise<GitState> {
    await switchBranch(this.getThread(threadId).cwd, branch);
    return this.getGitState(threadId);
  }

  async commit(threadId: string, message: string): Promise<GitState> {
    await commitChanges(this.getThread(threadId).cwd, message);
    return this.getGitState(threadId);
  }

  dispose(): void {
    for (const thread of this.threads.values()) {
      thread.unsubscribe?.();
      thread.session.dispose();
    }
    this.threads.clear();

    for (const terminal of this.terminals.values()) {
      terminal.runtime.kill();
    }
    this.terminals.clear();
  }

  private async createTerminalController(
    terminalId: string,
    title: string,
    cwd: string
  ): Promise<TerminalController> {
    const runtime = await this.createTerminalRuntime(cwd);

    const controller: TerminalController = {
      id: terminalId,
      title,
      cwd,
      runtime,
      buffer:
        runtime.mode === "fallback"
          ? "Pi Desktop note: native PTY support is unavailable, so this terminal is running in compatibility mode.\r\nInteractive shell behavior may be limited until node-pty is rebuilt for Electron.\r\n\r\n"
          : "",
      status: "running",
      exitCode: null,
    };

    runtime.onData((data) => {
      controller.buffer = `${controller.buffer}${data}`.slice(-MAX_TERMINAL_BUFFER);
      const payload: TerminalEventPayload = {
        terminalId,
        type: "data",
        data,
      };
      this.send(IPC.EVENT_TERMINAL, payload);
    });

    runtime.onExit(({ exitCode }) => {
      controller.status = "exited";
      controller.exitCode = exitCode;
      const payload: TerminalEventPayload = {
        terminalId,
        type: "exit",
        exitCode,
      };
      this.send(IPC.EVENT_TERMINAL, payload);
    });

    return controller;
  }

  private async createTerminalRuntime(cwd: string): Promise<TerminalRuntime> {
    try {
      const nodePty = await import("node-pty");
      const shell = readShellPath(getAgentDir());
      const isWindows = process.platform === "win32";
      const shellArgs = isWindows ? ["--login", "-i"] : ["-l"];
      const pty = nodePty.spawn(shell, shellArgs, {
        name: "xterm-256color",
        cols: 120,
        rows: 32,
        cwd,
        env: process.env as Record<string, string>,
      });

      return {
        mode: "pty",
        write: (data) => pty.write(data),
        resize: (cols, rows) => pty.resize(cols, rows),
        kill: () => pty.kill(),
        onData: (listener) => pty.onData(listener),
        onExit: (listener) =>
          pty.onExit(({ exitCode }) => listener({ exitCode })),
      };
    } catch (error) {
      console.warn("Falling back to compatibility terminal mode:", error);
      return this.createFallbackTerminalRuntime(cwd);
    }
  }

  private createFallbackTerminalRuntime(cwd: string): TerminalRuntime {
    const shell = readShellPath(getAgentDir());
    const isWindows = process.platform === "win32";
    const shellArgs = isWindows ? ["--login", "-i"] : ["-i"];
    const child: ChildProcessWithoutNullStreams = spawnChildProcess(
      shell,
      shellArgs,
      {
        cwd,
        env: {
          ...process.env,
          TERM: process.env.TERM || "xterm-256color",
        },
        stdio: "pipe",
      }
    );

    return {
      mode: "fallback",
      write: (data) => {
        if (!child.stdin.destroyed) {
          child.stdin.write(data);
        }
      },
      resize: () => {
        // Plain child-process fallback can't resize like a PTY.
      },
      kill: () => {
        if (!child.killed) {
          child.kill();
        }
      },
      onData: (listener) => {
        child.stdout.on("data", (chunk) => listener(chunk.toString("utf8")));
        child.stderr.on("data", (chunk) => listener(chunk.toString("utf8")));
      },
      onExit: (listener) => {
        child.on("exit", (code) => listener({ exitCode: code }));
      },
    };
  }

  private serializeThread(thread: ThreadController): ThreadSnapshot {
    const model = thread.session.model;
    const projectName = basename(thread.cwd) || thread.title;
    return {
      id: thread.id,
      title: thread.session.sessionName || thread.title,
      cwd: thread.cwd,
      projectName,
      sessionId: thread.session.sessionId || null,
      sessionName: thread.session.sessionName || null,
      sessionFile: thread.session.sessionFile || null,
      isStreaming: thread.session.isStreaming,
      currentModel: model
        ? {
            id: model.id,
            name: model.name,
            provider: model.provider,
          }
        : null,
      thinkingLevel: thread.session.thinkingLevel,
      error: thread.error,
      messages: JSON.parse(JSON.stringify(thread.session.messages)),
      stats: thread.session.getSessionStats(),
      tokensPerSecond: thread.tokensPerSecond,
      terminalId: thread.terminalId,
      createdAt: thread.createdAt,
      lastUpdated: thread.lastUpdated,
    };
  }

  private serializeEvent(event: AgentSessionEvent): any {
    return JSON.parse(JSON.stringify(event));
  }

  private getThread(threadId: string): ThreadController {
    const thread = this.threads.get(threadId);
    if (!thread) {
      throw new Error(`Unknown thread: ${threadId}`);
    }
    return thread;
  }

  private getTerminal(terminalId: string): TerminalController {
    const terminal = this.terminals.get(terminalId);
    if (!terminal) {
      throw new Error(`Unknown terminal: ${terminalId}`);
    }
    return terminal;
  }

  private emitWorkspaceUpdate(): void {
    this.persistManifest();
    this.send(IPC.EVENT_WORKSPACE, {
      workspace: this.getWorkspaceSnapshot(),
    });
  }

  private send(channel: string, payload: any): void {
    if (this.window && !this.window.isDestroyed()) {
      this.window.webContents.send(channel, payload);
    }
  }

  private readManifest(): StoredWorkspaceManifest {
    try {
      if (!existsSync(this.manifestPath)) {
        return { threads: [], standaloneTerminals: [] };
      }
      const manifest = JSON.parse(readFileSync(this.manifestPath, "utf8"));
      return {
        threads: Array.isArray(manifest.threads) ? manifest.threads : [],
        standaloneTerminals: Array.isArray(manifest.standaloneTerminals)
          ? manifest.standaloneTerminals
          : [],
      };
    } catch {
      return { threads: [], standaloneTerminals: [] };
    }
  }

  private persistManifest(): void {
    const manifest: StoredWorkspaceManifest = {
      threads: this.threadOrder
        .map((id) => this.threads.get(id))
        .filter((thread): thread is ThreadController => Boolean(thread))
        .map((thread) => ({
          id: thread.id,
          cwd: thread.cwd,
          title: thread.session.sessionName || thread.title,
          sessionFile: thread.session.sessionFile || null,
        })),
      standaloneTerminals: this.standaloneOrder
        .map((id) => this.standaloneTerminals.get(id))
        .filter((terminal): terminal is StandaloneTerminalSummary => Boolean(terminal))
        .map((terminal) => ({
          id: terminal.id,
          title: terminal.title,
          cwd: terminal.cwd,
        })),
    };

    mkdirSync(dirname(this.manifestPath), { recursive: true });
    writeFileSync(this.manifestPath, JSON.stringify(manifest, null, 2));
  }

  private readConfiguredModels(): ConfiguredModelRef[] {
    try {
      if (!existsSync(AGENT_MODELS_PATH)) {
        return [];
      }

      const config = JSON.parse(
        readFileSync(AGENT_MODELS_PATH, "utf8")
      ) as AgentModelsConfig;
      const configured: ConfiguredModelRef[] = [];

      for (const [providerName, providerConfig] of Object.entries(
        config.providers || {}
      )) {
        for (const model of providerConfig.models || []) {
          if (!model.id) continue;
          configured.push({
            provider: providerName,
            id: model.id,
          });
        }
      }

      return configured;
    } catch {
      return [];
    }
  }

  private readDefaultProvider(): string | null {
    try {
      if (!existsSync(AGENT_SETTINGS_PATH)) {
        return null;
      }

      const config = JSON.parse(
        readFileSync(AGENT_SETTINGS_PATH, "utf8")
      ) as AgentSettingsConfig;

      return config.defaultProvider || null;
    } catch {
      return null;
    }
  }

  async getCompactionSettings(): Promise<{ enabled: boolean; reserveTokens: number; keepRecentTokens: number }> {
    const defaults = { enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 };
    try {
      if (!existsSync(AGENT_SETTINGS_PATH)) return defaults;
      const config = JSON.parse(readFileSync(AGENT_SETTINGS_PATH, "utf8"));
      return {
        enabled: config.compaction?.enabled ?? defaults.enabled,
        reserveTokens: config.compaction?.reserveTokens ?? defaults.reserveTokens,
        keepRecentTokens: config.compaction?.keepRecentTokens ?? defaults.keepRecentTokens,
      };
    } catch {
      return defaults;
    }
  }

  async setCompactionSettings(settings: { enabled?: boolean; reserveTokens?: number; keepRecentTokens?: number }): Promise<{ success: boolean }> {
    try {
      let config: any = {};
      if (existsSync(AGENT_SETTINGS_PATH)) {
        config = JSON.parse(readFileSync(AGENT_SETTINGS_PATH, "utf8"));
      }
      if (!config.compaction) config.compaction = {};
      if (settings.enabled !== undefined) config.compaction.enabled = settings.enabled;
      if (settings.reserveTokens !== undefined) config.compaction.reserveTokens = settings.reserveTokens;
      if (settings.keepRecentTokens !== undefined) config.compaction.keepRecentTokens = settings.keepRecentTokens;
      writeFileSync(AGENT_SETTINGS_PATH, JSON.stringify(config, null, 2));
      console.log("[compaction] Settings updated:", JSON.stringify(config.compaction));
      return { success: true };
    } catch (err) {
      console.error("[compaction] Failed to save settings:", err);
      return { success: false };
    }
  }
}
