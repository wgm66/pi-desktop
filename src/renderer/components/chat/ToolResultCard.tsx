import { useState } from "react";
import type { ChatMessage } from "../../stores/workspace-store";
import MarkdownRenderer from "./MarkdownRenderer";

interface Props {
  message: ChatMessage;
}

export default function ToolResultCard({ message }: Props) {
  const [expanded, setExpanded] = useState(false);
  const textBlock = message.content.find((c) => c.type === "text");
  const text = textBlock?.text || "";
  const preview = text.slice(0, 200);
  const hasMore = text.length > 200;

  return (
    <div className="flex justify-center">
      <div className="max-w-[90%] rounded-xl border border-pi-border-muted bg-pi-card/50 overflow-hidden">
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-white/[0.02] transition-colors"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`shrink-0 text-pi-text-dim transition-transform ${expanded ? "rotate-90" : ""}`}>
            <polyline points="9 18 15 12 9 6" />
          </svg>
          <span className="text-[11px] font-medium text-pi-text-dim uppercase tracking-wider">
            工具结果
          </span>
          {hasMore && !expanded && (
            <span className="text-[11px] text-pi-text-dim/60 truncate flex-1">
              {preview}...
            </span>
          )}
        </button>
        {expanded && (
          <div className="px-3 pb-2 prose-pi">
            <MarkdownRenderer content={text} />
          </div>
        )}
        {!expanded && !hasMore && (
          <div className="px-3 pb-2 prose-pi">
            <MarkdownRenderer content={text} />
          </div>
        )}
      </div>
    </div>
  );
}
