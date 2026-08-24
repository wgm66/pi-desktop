import { useState } from "react";

interface Props {
  text: string;
  isStreaming: boolean;
}

export default function ThinkingBlock({ text, isStreaming }: Props) {
  const [expanded, setExpanded] = useState(false);

  const lines = text.split("\n");
  const preview = lines.slice(0, 2).join("\n");
  const hasMore = lines.length > 2 || text.length > 200;

  return (
    <div className="border-l-2 border-pi-text-dim/30 pl-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-xs text-pi-text-dim hover:text-pi-text-muted transition-colors mb-1"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`transition-transform ${expanded ? "rotate-90" : ""}`}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
        Thinking
        {isStreaming && (
          <span className="w-1.5 h-1.5 rounded-full bg-pi-accent animate-pulse" />
        )}
      </button>

      {(expanded || !hasMore) && (
        <p className="text-xs text-pi-text-dim whitespace-pre-wrap break-words leading-relaxed">
          {text}
        </p>
      )}

      {!expanded && hasMore && (
        <p className="text-xs text-pi-text-dim whitespace-pre-wrap break-words leading-relaxed">
          {preview}...
        </p>
      )}
    </div>
  );
}
