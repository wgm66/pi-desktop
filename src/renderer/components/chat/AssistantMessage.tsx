import type { ChatMessage } from "../../stores/workspace-store";
import { useWorkspaceStore } from "../../stores/workspace-store";
import ThinkingBlock from "./ThinkingBlock";
import ToolCall from "./ToolCall";
import MarkdownRenderer from "./MarkdownRenderer";

interface Props {
  message: ChatMessage;
  threadId: string;
  isStreaming: boolean;
}

export default function AssistantMessage({ message, threadId, isStreaming }: Props) {
  const toolExecutions = useWorkspaceStore(
    (state) => state.threads[threadId]?.toolExecutions || {}
  );

  const thinkingBlock = message.content.find((c) => c.type === "thinking");
  const textBlock = message.content.find((c) => c.type === "text");
  const toolCalls = message.content.filter((c) => c.type === "toolCall");

  return (
    <div className="space-y-3">
      {/* Thinking */}
      {thinkingBlock?.thinking && (
        <ThinkingBlock text={thinkingBlock.thinking} isStreaming={isStreaming} />
      )}

      {/* Tool calls */}
      {toolCalls.map((tc) => {
        const execution = tc.toolCallId
          ? toolExecutions[tc.toolCallId]
          : undefined;
        const resolvedToolName = execution?.toolName || tc.toolName || null;
        return (
          <ToolCall
            key={tc.toolCallId || `tc-${Math.random()}`}
            toolName={resolvedToolName}
            args={tc.args}
            execution={execution}
          />
        );
      })}

      {/* Text content */}
      {textBlock?.text && (
        <div className="prose-pi">
          <MarkdownRenderer content={textBlock.text} />
          {isStreaming && (
            <span className="inline-block w-2 h-4 bg-pi-accent/70 animate-pulse ml-0.5 align-text-bottom" />
          )}
        </div>
      )}

      {/* Usage stats */}
      {!isStreaming && message.usage && (
        <div className="text-[11px] text-pi-text-dim flex gap-3">
          {message.usage.total > 0 && (
            <span>{message.usage.total.toLocaleString()} tokens</span>
          )}
          {message.usage.cost?.total != null && message.usage.cost.total > 0 && (
            <span>${message.usage.cost.total.toFixed(4)}</span>
          )}
        </div>
      )}
    </div>
  );
}
