import { useEffect, useRef, useState } from "react";
import { useWorkspaceStore } from "../../stores/workspace-store";
import UserMessage from "./UserMessage";
import AssistantMessage from "./AssistantMessage";
import ToolResultCard from "./ToolResultCard";
import DecisionCard, { type DecisionEvent } from "./DecisionCard";

interface Props {
  threadId: string;
}

export default function MessageList({ threadId }: Props) {
  const messages = useWorkspaceStore(
    (state) => state.threads[threadId]?.messages || []
  );
  const isStreaming = useWorkspaceStore(
    (state) => state.threads[threadId]?.isStreaming || false
  );
  const threadError = useWorkspaceStore(
    (state) => state.threads[threadId]?.error || null
  );
  const clearError = useWorkspaceStore((state) => state.setThreadError);
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [pendingDecision, setPendingDecision] = useState<DecisionEvent | null>(null);

  useEffect(() => {
    if (!window.pi?.onUserDecision) return;
    const remove = window.pi.onUserDecision((payload: DecisionEvent) => {
      if (payload.threadId === threadId) {
        setPendingDecision(payload);
      }
    });
    return () => remove();
  }, [threadId]);

  const handleWheelCapture = (event: React.WheelEvent<HTMLDivElement>) => {
    // Ctrl+wheel handled by useZoomShortcuts hook's global wheel listener
    if (event.ctrlKey || event.metaKey) return;
    // Plain wheel: let native scroll work (remove preventDefault)
  };

  // Auto-scroll to bottom on new messages or streaming updates
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Only auto-scroll if user is near the bottom
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight <
      150;

    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isStreaming]);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onWheelCapture={handleWheelCapture}
      className="no-drag pi-transcript-fade h-full min-h-0 overflow-y-auto overscroll-contain px-10 py-8"
    >
      <div className="w-full max-w-none space-y-6">
        {messages.map((msg, i) => {
          if (msg.role === "user") {
            return <UserMessage key={msg.id} message={msg} threadId={threadId} />;
          }
          if (msg.role === "assistant") {
            return (
              <AssistantMessage
                key={msg.id}
                message={msg}
                threadId={threadId}
                isStreaming={isStreaming && i === messages.length - 1}
              />
            );
          }
          // Skip tool_result messages — now rendered as ToolResultCard
          if (msg.role === "tool_result") {
            return <ToolResultCard key={msg.id} message={msg} />;
          }
          return null;
        })}

        {pendingDecision && (
          <DecisionCard
            event={pendingDecision}
            onReply={(answer) => {
              window.pi.replyUserDecision(pendingDecision.decisionId, answer);
              setPendingDecision(null);
            }}
          />
        )}

        {threadError && (
          <div className="rounded-xl border border-pi-error/30 bg-pi-error/[0.07] px-4 py-3 text-[13px] text-pi-error flex items-start gap-3">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
              <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div className="flex-1 break-words whitespace-pre-wrap leading-5">{threadError}</div>
            <button
              onClick={() => clearError(threadId, null)}
              className="shrink-0 text-pi-error/70 hover:text-pi-error"
              aria-label="Dismiss"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        {/* Streaming indicator */}
        {isStreaming &&
          messages.length > 0 &&
          messages[messages.length - 1]?.role !== "assistant" && (
            <div className="flex items-center gap-2 text-pi-text-muted text-sm py-2">
              <div className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-pi-accent animate-bounce" />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-pi-accent animate-bounce"
                  style={{ animationDelay: "0.1s" }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-pi-accent animate-bounce"
                  style={{ animationDelay: "0.2s" }}
                />
              </div>
              Thinking...
            </div>
          )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
