import type { ToolDefinition } from "@earendil-works/pi-coding-agent";

export interface PendingDecision {
  resolve: (answer: string) => void;
  reject: (error: Error) => void;
  question: string;
  options?: string[];
  multiSelect?: boolean;
  createdAt: number;
}

export type UserDecisionCallback = (event: {
  threadId: string;
  decisionId: string;
  question: string;
  options?: string[];
  multiSelect?: boolean;
}) => void;

const DECISION_TIMEOUT_MS = 120_000;
const pendingDecisions = new Map<string, PendingDecision>();

export function resolveUserDecision(decisionId: string, answer: string): boolean {
  const pending = pendingDecisions.get(decisionId);
  if (!pending) return false;
  pendingDecisions.delete(decisionId);
  pending.resolve(answer);
  return true;
}

export function rejectUserDecision(decisionId: string, error: Error): boolean {
  const pending = pendingDecisions.get(decisionId);
  if (!pending) return false;
  pendingDecisions.delete(decisionId);
  pending.reject(error);
  return true;
}

const askUserParams = {
  type: "object",
  properties: {
    question: { type: "string", description: "The question to ask the user" },
    options: {
      type: "array",
      items: { type: "string" },
      description: "Available choices. If provided, user selects from these. If omitted, user types a free-text answer.",
    },
    multiSelect: {
      type: "boolean",
      description: "When true with options, allow multiple selections. Default false (single select).",
    },
  },
  required: ["question"],
};

export function createAskUserTool(
  threadId: string,
  onDecisionRequired: UserDecisionCallback
): any {
  return {
    name: "ask_user",
    label: "询问用户",
    description:
      "Ask the user a question at a decision point. Use this when you need clarification, preference selection, or approval before proceeding. Supports two modes: (1) text question (no options), (2) multi-select options (provide options array). The user's reply is returned as the tool result.",
    promptSnippet:
      "ask_user: ask the user a question at a decision point (supports text or multi-select options)",
    parameters: askUserParams,
    renderShell: "self" as const,
    async execute(
      toolCallId: string,
      params: any,
      signal: AbortSignal | undefined,
      onUpdate: any,
      ctx: any
    ) {
      const decisionId = `decision-${toolCallId}`;
      const question: string = params.question;
      const options: string[] | undefined = params.options;
      const multiSelect: boolean = params.multiSelect ?? false;

      return new Promise((resolve) => {
        pendingDecisions.set(decisionId, {
          resolve: (answer: string) => {
            resolve({
              toolCallId,
              content: [{ type: "text", text: answer }],
              details: { question, answer, mode: options ? "select" : "text" },
            });
          },
          reject: (err: Error) => {
            resolve({
              toolCallId,
              content: [{ type: "text", text: `Error: ${err.message}` }],
              details: { question, answer: "error", mode: options ? "select" : "text" },
            });
          },
          question,
          options,
          multiSelect,
          createdAt: Date.now(),
        });

        onDecisionRequired({
          threadId,
          decisionId,
          question,
          options,
          multiSelect,
        });

        const timeout = setTimeout(() => {
          const pending = pendingDecisions.get(decisionId);
          if (pending) {
            pendingDecisions.delete(decisionId);
            resolve({
              toolCallId,
              content: [{ type: "text", text: "用户未在超时时间内回复（超时）" }],
              details: { question, answer: "timeout", mode: options ? "select" : "text" },
            });
          }
        }, DECISION_TIMEOUT_MS);

        if (signal) {
          signal.addEventListener("abort", () => {
            clearTimeout(timeout);
            const pending = pendingDecisions.get(decisionId);
            if (pending) {
              pendingDecisions.delete(decisionId);
              resolve({
                toolCallId,
                content: [{ type: "text", text: "用户取消了请求" }],
                details: { question, answer: "aborted", mode: options ? "select" : "text" },
              });
            }
          });
        }
      });
    },
  };
}
