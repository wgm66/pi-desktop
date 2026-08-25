import { useState } from "react";
import type { ToolExecution } from "../../stores/workspace-store";

interface Props {
  toolName: string | null;
  args: any;
  execution?: ToolExecution;
}

const TOOL_ICONS: Record<string, string> = {
  bash: "terminal",
  read: "file",
  edit: "pencil",
  write: "file-plus",
  grep: "search",
  find: "folder-search",
  ls: "list",
};

function getToolSummary(toolName: string | null, args: any): string {
  if (!toolName) return "Harness omitted tool name";
  if (!args) return toolName;
  switch (toolName) {
    case "bash":
      return args.command
        ? `$ ${args.command.length > 80 ? args.command.slice(0, 80) + "..." : args.command}`
        : "bash";
    case "read":
      return args.path || args.file_path || "read file";
    case "edit":
      return args.path || args.file_path || "edit file";
    case "write":
      return args.path || args.file_path || "write file";
    case "grep":
      return `grep "${args.pattern || ""}"`;
    case "find":
      return `find "${args.pattern || args.glob || ""}"`;
    case "ls":
      return args.path || "ls";
    case "look_at":
      return args.file_path || args.goal || "look_at";
    default:
      return toolName;
  }
}

function formatResult(toolName: string | null, result: any): string {
  if (!result) return "";
  if (typeof result === "string") return result;
  if (result.content) {
    if (Array.isArray(result.content)) {
      return result.content
        .filter((c: any) => c.type === "text")
        .map((c: any) => c.text)
        .join("\n");
    }
    return String(result.content);
  }
  if (result.output) return result.output;
  if (result.text) return result.text;
  return JSON.stringify(result, null, 2);
}

function extractResultImages(result: any): Array<{ base64?: string; mimeType?: string; url?: string }> {
  if (!result) return [];
  if (result.content && Array.isArray(result.content)) {
    return result.content
      .filter((c: any) => c.type === "image" || (c.image && (c.image.base64 || c.image.url)))
      .map((c: any) => c.image || c);
  }
  return [];
}

export default function ToolCall({ toolName, args, execution }: Props) {
  const [expanded, setExpanded] = useState(false);

  const status = execution?.status || "done";
  const isError = execution?.isError || false;
  const result = execution?.result;
  const summary = getToolSummary(toolName, args);
  const displayToolName = toolName || "Missing tool name";

  const statusColor =
    status === "running"
      ? "text-pi-accent"
      : isError
        ? "text-pi-error"
        : "text-pi-success";
  const bgColor =
    status === "running"
      ? "bg-pi-card"
      : isError
        ? "bg-pi-tool-error-bg"
        : "bg-pi-tool-success-bg";

  return (
    <div
      className={`overflow-hidden rounded-[18px] border border-pi-border-muted/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.02),0_0_24px_rgba(68,96,255,0.05)] ${bgColor}`}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.02] transition-colors"
      >
        {/* Status indicator */}
        {status === "running" ? (
          <div className="w-3.5 h-3.5 border-2 border-pi-accent border-t-transparent rounded-full animate-spin shrink-0" />
        ) : (
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`shrink-0 ${statusColor}`}
          >
            {isError ? (
              <>
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </>
            ) : (
              <>
                <circle cx="12" cy="12" r="10" />
                <polyline points="9 12 12 15 16 10" />
              </>
            )}
          </svg>
        )}

        {/* Tool name */}
        <span className="text-xs font-mono text-pi-text-muted">{displayToolName}</span>

        {/* Summary */}
        <span className="text-xs text-pi-text-dim truncate flex-1">
          {summary}
        </span>

        {/* Expand icon */}
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`shrink-0 text-pi-text-dim transition-transform ${expanded ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="border-t border-pi-border-muted px-3 py-2 space-y-2">
          {/* Args */}
          {args && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-pi-text-dim">
                Arguments
              </span>
              <pre className="text-xs text-pi-text-muted mt-1 overflow-x-auto whitespace-pre-wrap break-words font-mono bg-pi-bg/50 rounded p-2">
                {typeof args === "string"
                  ? args
                  : JSON.stringify(args, null, 2)}
              </pre>
            </div>
          )}

          {/* Result */}
          {result && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-pi-text-dim">
                Result
              </span>
              <pre
                className={`text-xs mt-1 overflow-x-auto whitespace-pre-wrap break-words font-mono rounded p-2 max-h-80 overflow-y-auto ${
                  isError
                    ? "text-pi-error bg-pi-tool-error-bg"
                    : "text-pi-text-muted bg-pi-bg/50"
                }`}
              >
                {formatResult(toolName, result)}
              </pre>
              {extractResultImages(result).map((img, i) => {
                const imgSrc = img.base64
                  ? `data:${img.mimeType || "image/png"};base64,${img.base64}`
                  : img.url;
                if (!imgSrc) return null;
                return (
                  <img
                    key={`result-img-${i}`}
                    src={imgSrc}
                    alt="Tool result image"
                    className="mt-2 max-w-full h-auto rounded-lg border border-pi-border-muted"
                  />
                );
              })}
            </div>
          )}

          {/* Streaming partial result */}
          {status === "running" && execution?.partialResult && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-pi-text-dim">
                Output
              </span>
              <pre className="text-xs text-pi-text-muted mt-1 overflow-x-auto whitespace-pre-wrap break-words font-mono bg-pi-bg/50 rounded p-2 max-h-40 overflow-y-auto">
                {formatResult(toolName, execution.partialResult)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
