import { useState, useRef, useCallback, useEffect, useMemo, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceStore } from "../../stores/workspace-store";
import ModelSelector from "../controls/ModelSelector";
import ThinkingSelector from "../controls/ThinkingSelector";

interface Props {
  threadId: string;
}

interface SlashCommand {
  command: string;
  label: string;
  description: string;
}

const STATIC_COMMANDS: SlashCommand[] = [
  { command: "/new", label: "新建对话", description: "开始一个新的对话线程" },
  { command: "/compact", label: "压缩上下文", description: "压缩对话历史以节省 token" },
  { command: "/settings", label: "设置", description: "打开插件/设置视图" },
  { command: "/plugins", label: "插件", description: "打开插件管理视图" },
  { command: "/quit", label: "退出", description: "关闭窗口" },
  { command: "/help", label: "帮助", description: "显示命令列表" },
];

const HELP_TEXT_PREFIX = `可用命令：\n`;

export default function InputBar({ threadId }: Props) {
  const [text, setText] = useState("");
  const [selectedCmdIndex, setSelectedCmdIndex] = useState(0);
  const [fileSearchResults, setFileSearchResults] = useState<Array<{ path: string; name: string }>>([]);
  const [showFileSearch, setShowFileSearch] = useState(false);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const isStreaming = useWorkspaceStore(
    (state) => state.threads[threadId]?.isStreaming || false
  );
  const addUserMessage = useWorkspaceStore((state) => state.addUserMessage);
  const setThreadError = useWorkspaceStore((state) => state.setThreadError);
  const setNewThreadDialogOpen = useWorkspaceStore(
    (state) => state.setNewThreadDialogOpen
  );
  const setActiveView = useWorkspaceStore((state) => state.setActiveView);
  const [dynamicCommands, setDynamicCommands] = useState<SlashCommand[]>([]);
  const cwd = useWorkspaceStore((state) => state.threads[threadId]?.cwd || "");
  const [commandsFetched, setCommandsFetched] = useState(false);

  // Fetch slash commands with retry (3 attempts, 1s delay)
  const fetchCommands = useCallback((tid: string, attempt = 0) => {
    if (!window.pi?.getSlashCommands) return;
    window.pi.getSlashCommands(tid).then((cmds: Array<{ name: string; description: string }>) => {
      const mapped: SlashCommand[] = cmds.map((c) => ({
        command: "/" + c.name,
        label: c.name,
        description: c.description || "",
      }));
      setDynamicCommands(mapped);
      setCommandsFetched(true);
    }).catch((err) => {
      console.error("[getSlashCommands] Error:", err);
      if (attempt < 2) {
        setTimeout(() => fetchCommands(tid, attempt + 1), 1000);
      }
    });
  }, []);

  // Initial fetch on mount
  useEffect(() => {
    setCommandsFetched(false);
    fetchCommands(threadId);
  }, [threadId, fetchCommands]);

  const allCommands = useMemo(() => {
    const seen = new Set<string>();
    const merged: SlashCommand[] = [];
    for (const cmd of STATIC_COMMANDS) {
      if (!seen.has(cmd.command)) { seen.add(cmd.command); merged.push(cmd); }
    }
    for (const cmd of dynamicCommands) {
      if (!seen.has(cmd.command)) { seen.add(cmd.command); merged.push(cmd); }
    }
    return merged;
  }, [dynamicCommands]);

  const showSlashMenu = text.startsWith("/") && !text.includes(" ");

  // Lazy re-fetch when user first types /
  useEffect(() => {
    if (showSlashMenu && !commandsFetched) {
      fetchCommands(threadId);
    }
  }, [showSlashMenu, commandsFetched, threadId, fetchCommands]);

  useLayoutEffect(() => {
    if ((showSlashMenu || showFileSearch) && textareaRef.current) {
      const rect = textareaRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.top - 8, left: rect.left });
    }
  }, [showSlashMenu, showFileSearch]);

  // @ file search: detect @ at end of text or after last space
  const atTrigger = useMemo(() => {
    const lastAt = text.lastIndexOf("@");
    if (lastAt === -1) return false;
    const afterAt = text.slice(lastAt + 1);
    return !afterAt.includes(" ");
  }, [text]);

  const atQuery = useMemo(() => {
    const lastAt = text.lastIndexOf("@");
    if (lastAt === -1) return "";
    return text.slice(lastAt + 1);
  }, [text]);

  useEffect(() => {
    if (!atTrigger) {
      setShowFileSearch(false);
      setFileSearchResults([]);
      return;
    }
    if (!window.pi?.searchFiles) {
      setShowFileSearch(false);
      return;
    }
    const searchCwd = cwd || "G:\\pi agent\\Pi Desktop";
    const timer = setTimeout(() => {
      window.pi.searchFiles(searchCwd, atQuery).then((results: Array<{ path: string; name: string }>) => {
        setFileSearchResults(results);
        setShowFileSearch(true);
        setSelectedFileIndex(0);
      }).catch((err) => {
        console.error("[searchFiles] Error:", err, "cwd:", searchCwd, "query:", atQuery);
        setShowFileSearch(false);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [atTrigger, atQuery, cwd]);

  const filteredCommands = useMemo(() => {
    if (!showSlashMenu) return [];
    const q = text.toLowerCase();
    if (q === "/") return allCommands;
    return allCommands.filter((c) => c.command.startsWith(q));
  }, [text, showSlashMenu, allCommands]);

  useEffect(() => {
    setSelectedCmdIndex(0);
  }, [filteredCommands]);

  const executeCommand = useCallback(
    (cmd: string) => {
      if (cmd === "/compact" || cmd.startsWith("/compact ")) {
        const compactInstructions = cmd.includes(" ") ? cmd.substring(cmd.indexOf(" ") + 1) : undefined;
        addUserMessage(threadId, "/compact" + (compactInstructions ? " " + compactInstructions : ""));
        window.pi.compact(threadId, compactInstructions).then((result: any) => {
          if (result?.skipped) {
            setThreadError(threadId, "Context is already minimal \u2014 nothing to compact.");
          } else {
            setThreadError(threadId, null);
          }
        }).catch((e: unknown) => {
          console.error("compact failed:", e);
          setThreadError(threadId, "Compact failed: " + String(e));
        });
        setText("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
        return true;
      }
      switch (cmd) {
        case "/new":
          setNewThreadDialogOpen(true);
          break;
        case "/settings":
        case "/plugins":
          setActiveView("plugins");
          break;
        case "/quit":
          window.close();
          break;
        case "/help":
          addUserMessage(threadId, "/help");
          setThreadError(threadId, HELP_TEXT_PREFIX + allCommands.map((c) => `${c.command}  ${c.label} — ${c.description}`).join("\n"));
          break;
        default:
          // Pass through all unknown slash commands to pi's AgentSession
          // pi handles its own commands (model, login, logout, tree, etc.)
          // and plugin-registered commands (oh-my-pi-doctor, websearch, acm, etc.)
          addUserMessage(threadId, cmd);
          window.pi.prompt(threadId, cmd).catch((e: unknown) =>
            console.error("command failed:", e)
          );
          break;
      }
      setText("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      return true;
    },
    [threadId, addUserMessage, setThreadError, setNewThreadDialogOpen, setActiveView, allCommands]
  );

  const send = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;

    if (trimmed.startsWith("/")) {
      const spaceIdx = trimmed.indexOf(" ");
      const cmdName = (spaceIdx > 0 ? trimmed.substring(0, spaceIdx) : trimmed).toLowerCase();
      const matched = allCommands.find(
        (c) => c.command === cmdName
      );
      if (matched) {
        const handled = executeCommand(cmdName + (spaceIdx > 0 ? trimmed.substring(spaceIdx) : ""));
        if (handled) return;
      }
    }

    addUserMessage(threadId, trimmed);
    setThreadError(threadId, null);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      await window.pi.prompt(threadId, trimmed);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("Failed to send prompt:", err);
      setThreadError(threadId, message);
    }
  }, [text, isStreaming, addUserMessage, setThreadError, threadId, executeCommand]);

  const handleAbort = useCallback(async () => {
    try {
      await window.pi.abort(threadId);
    } catch (err) {
      console.error("Failed to abort:", err);
    }
  }, [threadId]);

  const insertFileRef = useCallback((filePath: string) => {
    const lastAt = text.lastIndexOf("@");
    if (lastAt === -1) return;
    const before = text.slice(0, lastAt);
    setText(before + `@${filePath} `);
    setShowFileSearch(false);
    setFileSearchResults([]);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [text]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // File search navigation
      if (showFileSearch && fileSearchResults.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedFileIndex((i) => (i + 1) % fileSearchResults.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedFileIndex((i) => (i - 1 + fileSearchResults.length) % fileSearchResults.length);
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          insertFileRef(fileSearchResults[selectedFileIndex].path);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setShowFileSearch(false);
          return;
        }
      }

      if (showSlashMenu && filteredCommands.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedCmdIndex((i) => (i + 1) % filteredCommands.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedCmdIndex(
            (i) => (i - 1 + filteredCommands.length) % filteredCommands.length
          );
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          executeCommand(filteredCommands[selectedCmdIndex].command);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setText("");
          return;
        }
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        send();
      }
      if (e.key === "Escape" && isStreaming) {
        handleAbort();
      }
    },
    [send, isStreaming, handleAbort, showSlashMenu, filteredCommands, selectedCmdIndex, executeCommand, showFileSearch, fileSearchResults, selectedFileIndex, insertFileRef]
  );

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 200) + "px";
    }
  }, [text]);

  // Focus on mount
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  return (
    <div className="no-drag shrink-0 bg-pi-bg px-5 pb-4 pt-2">
      <div className="w-full max-w-none">
        {showSlashMenu && filteredCommands.length > 0 && createPortal(
          <div className="fixed w-[400px] max-h-64 overflow-y-auto rounded-[18px] border border-pi-border-muted bg-pi-card shadow-xl z-[9999] py-1" style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px`, transform: 'translateY(-100%)' }}>
            {filteredCommands.map((c, i) => (
              <button
                key={c.command}
                onMouseEnter={() => setSelectedCmdIndex(i)}
                onClick={() => executeCommand(c.command)}
                className={`flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] transition-colors ${
                  i === selectedCmdIndex ? "bg-white/[0.06] text-pi-text" : "text-pi-text-dim hover:bg-white/[0.04]"
                }`}
              >
                <span className="w-16 shrink-0 font-mono text-pi-text-strong">{c.command}</span>
                <span className="font-medium">{c.label}</span>
                <span className="ml-auto truncate text-xs text-pi-text-dim">{c.description}</span>
              </button>
            ))}
          </div>,
          document.body
        )}

        {showFileSearch && createPortal(
          <div className="fixed w-[400px] max-h-64 overflow-y-auto rounded-[18px] border border-pi-border-muted bg-pi-card shadow-xl z-[9999] py-1" style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px`, transform: 'translateY(-100%)' }}>
            {fileSearchResults.length === 0 ? (
              <div className="px-4 py-3 text-[13px] text-pi-text-dim">未找到匹配文件</div>
            ) : (
              fileSearchResults.map((f, i) => (
                <button
                  key={f.path}
                  onMouseEnter={() => setSelectedFileIndex(i)}
                  onClick={() => insertFileRef(f.path)}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] transition-colors ${
                    i === selectedFileIndex ? "bg-white/[0.06] text-pi-text" : "text-pi-text-dim hover:bg-white/[0.04]"
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-pi-accent">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span className="font-medium truncate">{f.name}</span>
                  <span className="ml-auto truncate text-xs text-pi-text-dim">{f.path}</span>
                </button>
              ))
            )}
          </div>,
          document.body
        )}

        <div className="pi-composer rounded-[22px] transition-colors focus-within:border-pi-border-strong">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入消息，/ 查看命令，@ 搜索文件"
            rows={1}
            className="w-full resize-none bg-transparent px-5 pb-2 pt-4 text-[14px] leading-6 text-pi-text outline-none placeholder-pi-text-dim"
          />

          <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-1">
            <div className="flex items-center gap-1.5">
              <button className="flex h-8 w-8 items-center justify-center rounded-full text-pi-text-dim transition-colors hover:bg-white/[0.05] hover:text-pi-text">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
              <ModelSelector threadId={threadId} />
              <ThinkingSelector threadId={threadId} />
            </div>

            {isStreaming ? (
              <button
                onClick={handleAbort}
                className="flex h-8 items-center gap-1.5 rounded-full border border-pi-error/30 bg-pi-error/10 px-3 text-[13px] text-pi-error hover:bg-pi-error/20 transition-colors"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
                Stop
              </button>
            ) : (
              <button
                onClick={send}
                disabled={!text.trim()}
                className="pi-btn-gradient flex h-9 w-9 items-center justify-center rounded-full transition-all hover:scale-[1.02]"
                aria-label="Send"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
