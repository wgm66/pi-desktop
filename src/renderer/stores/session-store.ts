import { create } from "zustand";
import type { ModelInfo } from "../../shared/types";

export interface ContentBlock {
  type: "text" | "thinking" | "toolCall" | "toolResult" | "image";
  text?: string;
  thinking?: string;
  toolCallId?: string;
  toolName?: string;
  args?: any;
  result?: any;
  isError?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "tool_result" | "custom";
  content: ContentBlock[];
  timestamp: number;
  model?: string;
  provider?: string;
  usage?: {
    input: number;
    output: number;
    total: number;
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

interface SessionState {
  ready: boolean;
  isStreaming: boolean;
  messages: ChatMessage[];
  currentModel: ModelInfo | null;
  thinkingLevel: string;
  sessionId: string | null;
  sessionName: string | null;
  toolExecutions: Map<string, ToolExecution>;
  error: string | null;

  // Streaming accumulation
  _streamingText: string;
  _streamingThinking: string;

  // Actions
  setReady: (state: any) => void;
  setError: (error: string | null) => void;
  setModel: (model: ModelInfo | null) => void;
  setThinkingLevel: (level: string) => void;
  setStreaming: (streaming: boolean) => void;
  addUserMessage: (text: string) => void;
  handleEvent: (event: any) => void;
  loadMessages: (messages: any[]) => void;
  reset: () => void;
}

function parseMessages(rawMessages: any[]): ChatMessage[] {
  return rawMessages.map((m, i) => ({
    id: m.id || `msg-${i}`,
    role: m.role === "toolResult" ? "tool_result" : m.role,
    content: (m.content || []).map((c: any) => ({
      type: c.type,
      text: c.type === "text" ? c.text : undefined,
      thinking: c.type === "thinking" ? (c.text || c.thinking) : undefined,
      toolCallId: c.toolCallId || c.id,
      toolName: c.toolName || c.name,
      args: c.args ?? c.arguments,
      result: c.result,
      isError: c.isError,
    })),
    timestamp: m.timestamp || Date.now(),
    model: m.model,
    provider: m.provider,
    usage: m.usage,
    stopReason: m.stopReason,
  }));
}

export const useSessionStore = create<SessionState>((set, get) => ({
  ready: false,
  isStreaming: false,
  messages: [],
  currentModel: null,
  thinkingLevel: "medium",
  sessionId: null,
  sessionName: null,
  toolExecutions: new Map(),
  error: null,
  _streamingText: "",
  _streamingThinking: "",

  setReady: (state) =>
    set({
      ready: true,
      currentModel: state?.model || null,
      thinkingLevel: state?.thinkingLevel || "medium",
      sessionId: state?.sessionId || null,
      sessionName: state?.sessionName || null,
    }),

  setError: (error) => set({ error }),
  setModel: (model) => set({ currentModel: model }),
  setThinkingLevel: (level) => set({ thinkingLevel: level }),
  setStreaming: (streaming) => set({ isStreaming: streaming }),

  addUserMessage: (text) => {
    const msg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: [{ type: "text", text }],
      timestamp: Date.now(),
    };
    set((s) => ({ messages: [...s.messages, msg] }));
  },

  handleEvent: (event) => {
    const state = get();

    switch (event.type) {
      case "agent_start":
        set({ isStreaming: true, _streamingText: "", _streamingThinking: "" });
        break;

      case "agent_end":
        set({ isStreaming: false, toolExecutions: new Map() });
        break;

      case "message_start":
        if (event.message?.role === "assistant") {
          const msg: ChatMessage = {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content: [],
            timestamp: Date.now(),
            model: event.message.model,
            provider: event.message.provider,
          };
          set((s) => ({
            messages: [...s.messages, msg],
            _streamingText: "",
            _streamingThinking: "",
          }));
        }
        break;

      case "message_update": {
        const subEvent = event.assistantMessageEvent;
        if (!subEvent) break;

        if (subEvent.type === "text_delta" && subEvent.delta) {
          const newText = state._streamingText + subEvent.delta;
          set({ _streamingText: newText });
          // Update the last assistant message
          set((s) => {
            const msgs = [...s.messages];
            const last = msgs[msgs.length - 1];
            if (last?.role === "assistant") {
              const textBlock = last.content.find((c) => c.type === "text");
              if (textBlock) {
                textBlock.text = newText;
              } else {
                last.content.push({ type: "text", text: newText });
              }
              msgs[msgs.length - 1] = { ...last, content: [...last.content] };
            }
            return { messages: msgs };
          });
        }

        if (subEvent.type === "thinking_delta" && subEvent.delta) {
          const newThinking = state._streamingThinking + subEvent.delta;
          set({ _streamingThinking: newThinking });
          set((s) => {
            const msgs = [...s.messages];
            const last = msgs[msgs.length - 1];
            if (last?.role === "assistant") {
              const thinkBlock = last.content.find(
                (c) => c.type === "thinking"
              );
              if (thinkBlock) {
                thinkBlock.thinking = newThinking;
              } else {
                last.content.unshift({ type: "thinking", thinking: newThinking });
              }
              msgs[msgs.length - 1] = { ...last, content: [...last.content] };
            }
            return { messages: msgs };
          });
        }

        if (subEvent.type === "toolcall_end" && subEvent.toolCall) {
          set((s) => {
            const msgs = [...s.messages];
            const last = msgs[msgs.length - 1];
            if (last?.role === "assistant") {
              last.content.push({
                type: "toolCall",
                toolCallId: subEvent.toolCall.toolCallId || subEvent.toolCall.id,
                toolName: subEvent.toolCall.toolName || subEvent.toolCall.name,
                args: subEvent.toolCall.args ?? subEvent.toolCall.arguments,
              });
              msgs[msgs.length - 1] = { ...last, content: [...last.content] };
            }
            return { messages: msgs };
          });
        }
        break;
      }

      case "message_end":
        if (event.message) {
          set((s) => {
            const msgs = [...s.messages];
            const last = msgs[msgs.length - 1];
            if (last?.role === "assistant") {
              msgs[msgs.length - 1] = {
                ...last,
                usage: event.message.usage,
                stopReason: event.message.stopReason,
              };
            }
            return { messages: msgs, _streamingText: "", _streamingThinking: "" };
          });
        }
        break;

      case "tool_execution_start": {
        const execs = new Map(state.toolExecutions);
        execs.set(event.toolCallId, {
          toolCallId: event.toolCallId,
          toolName: event.toolName,
          args: event.args,
          status: "running",
        });
        set({ toolExecutions: execs });
        break;
      }

      case "tool_execution_update": {
        const execs = new Map(state.toolExecutions);
        const existing = execs.get(event.toolCallId);
        if (existing) {
          execs.set(event.toolCallId, {
            ...existing,
            partialResult: event.partialResult,
          });
          set({ toolExecutions: execs });
        }
        break;
      }

      case "tool_execution_end": {
        const execs = new Map(state.toolExecutions);
        const existing = execs.get(event.toolCallId);
        if (existing) {
          execs.set(event.toolCallId, {
            ...existing,
            status: event.isError ? "error" : "done",
            result: event.result,
            isError: event.isError,
          });
          set({ toolExecutions: execs });
        }
        break;
      }

      case "turn_end": {
        // Add tool results from the turn
        if (event.toolResults?.length) {
          set((s) => {
            const newMsgs = parseMessages(event.toolResults);
            return { messages: [...s.messages, ...newMsgs] };
          });
        }
        break;
      }
    }
  },

  loadMessages: (rawMessages) => {
    set({ messages: parseMessages(rawMessages) });
  },

  reset: () =>
    set({
      messages: [],
      isStreaming: false,
      toolExecutions: new Map(),
      error: null,
      _streamingText: "",
      _streamingThinking: "",
    }),
}));
