import { useEffect } from "react";
import type { WorkspaceSnapshot } from "../../shared/types";
import { useWorkspaceStore } from "../stores/workspace-store";

const PREVIEW_WORKSPACE: WorkspaceSnapshot = {
  threads: [
    {
      id: "preview-thread-1",
      title: "pi-desktop",
      cwd: "/Users/jakeleistra/Developer/pi-desktop",
      projectName: "Developer",
      sessionId: null,
      sessionName: null,
      sessionFile: "/Users/jakeleistra/.pi/sessions/pi-desktop.json",
      isStreaming: false,
      currentModel: {
        id: "gpt-5.4",
        name: "GPT-5.4",
        provider: "openai",
      },
      thinkingLevel: "medium",
      error: null,
      messages: [],
      stats: {
        totalMessages: 4,
        tokens: { total: 4848 },
        toolCalls: 0,
        cost: 0.0139,
      },
      terminalId: null,
      createdAt: new Date("2026-04-13T01:00:00.000Z").toISOString(),
      lastUpdated: new Date("2026-04-13T01:30:00.000Z").toISOString(),
    },
    {
      id: "preview-thread-2",
      title: "Developer",
      cwd: "/Users/jakeleistra/Developer",
      projectName: "Developer",
      sessionId: null,
      sessionName: null,
      sessionFile: null,
      isStreaming: false,
      currentModel: {
        id: "gpt-5.4",
        name: "GPT-5.4",
        provider: "openai",
      },
      thinkingLevel: "medium",
      error: null,
      messages: [],
      stats: {
        totalMessages: 0,
        tokens: { total: 0 },
        toolCalls: 0,
        cost: 0,
      },
      terminalId: null,
      createdAt: new Date("2026-04-13T01:10:00.000Z").toISOString(),
      lastUpdated: new Date("2026-04-13T01:10:00.000Z").toISOString(),
    },
  ],
  standaloneTerminals: [
    {
      id: "preview-terminal-1",
      title: "jakeleistra Shell",
      cwd: "/Users/jakeleistra",
      terminalId: "preview-terminal-runtime-1",
      createdAt: new Date("2026-04-13T01:20:00.000Z").toISOString(),
      lastUpdated: new Date("2026-04-13T01:20:00.000Z").toISOString(),
    },
    {
      id: "preview-terminal-2",
      title: "jakeleistra Shell",
      cwd: "/Users/jakeleistra",
      terminalId: "preview-terminal-runtime-2",
      createdAt: new Date("2026-04-13T01:21:00.000Z").toISOString(),
      lastUpdated: new Date("2026-04-13T01:21:00.000Z").toISOString(),
    },
  ],
};

export function useWorkspaceBootstrap() {
  const setReady = useWorkspaceStore((state) => state.setReady);
  const setError = useWorkspaceStore((state) => state.setError);
  const hydrateWorkspace = useWorkspaceStore((state) => state.hydrateWorkspace);
  const handleThreadEvent = useWorkspaceStore((state) => state.handleThreadEvent);
  const handleTerminalEvent = useWorkspaceStore((state) => state.handleTerminalEvent);

  useEffect(() => {
    if (!window.pi) {
      setReady(PREVIEW_WORKSPACE);
      return;
    }

    const removeReady = window.pi.onReady((workspace) => setReady(workspace));
    const removeError = window.pi.onError((error) => setError(error));
    const removeWorkspace = window.pi.onWorkspaceEvent((payload) =>
      hydrateWorkspace(payload.workspace)
    );
    const removeThread = window.pi.onThreadEvent((payload) =>
      handleThreadEvent(payload.threadId, payload.event)
    );
    const removeTerminal = window.pi.onTerminalEvent((payload) =>
      handleTerminalEvent(payload)
    );

    window.pi
      .getWorkspace()
      .then((workspace) => setReady(workspace))
      .catch((error) =>
        setError(error instanceof Error ? error.message : String(error))
      );

    return () => {
      removeReady();
      removeError();
      removeWorkspace();
      removeThread();
      removeTerminal();
    };
  }, [handleTerminalEvent, handleThreadEvent, hydrateWorkspace, setError, setReady]);
}
