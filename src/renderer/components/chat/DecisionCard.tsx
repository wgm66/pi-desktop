import { useState } from "react";

export interface DecisionEvent {
  threadId: string;
  decisionId: string;
  question: string;
  options?: string[];
  multiSelect?: boolean;
}

interface Props {
  event: DecisionEvent;
  onReply: (answer: string) => void;
}

export default function DecisionCard({ event, onReply }: Props) {
  const [textInput, setTextInput] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const hasOptions = !!(event.options && event.options.length > 0);
  const isMultiSelect = event.multiSelect ?? false;

  const toggleOption = (option: string) => {
    if (isMultiSelect) {
      setSelectedOptions((prev) =>
        prev.includes(option)
          ? prev.filter((o) => o !== option)
          : [...prev, option]
      );
    } else {
      setSelectedOptions([option]);
    }
  };

  const handleSubmit = () => {
    if (hasOptions) {
      const answer = selectedOptions.join(", ");
      if (answer) {
        onReply(answer);
      }
    } else {
      const answer = textInput.trim();
      if (answer) {
        onReply(answer);
      }
    }
  };

  return (
    <div className="rounded-2xl border border-pi-border-muted bg-pi-card px-5 py-4 my-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pi-accent/10 text-pi-accent">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </div>
        <div className="flex-1">
          <div className="text-[10px] uppercase tracking-[0.22em] text-pi-text-dim">
            问题
          </div>
          <div className="pt-1 text-[14px] leading-6 text-pi-text">
            {event.question}
          </div>
        </div>
      </div>

      {hasOptions ? (
        <div className="mt-4 space-y-2">
          {event.options!.map((option) => {
            const selected = selectedOptions.includes(option);
            return (
              <button
                key={option}
                onClick={() => toggleOption(option)}
                className={`flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-[13px] transition-colors ${
                  selected
                    ? "border-pi-accent/40 bg-pi-accent/[0.08] text-pi-text"
                    : "border-pi-border-muted bg-pi-bg/60 text-pi-text-muted hover:border-pi-border-muted hover:bg-pi-info"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                    isMultiSelect ? "" : "rounded-full"
                  } ${
                    selected
                      ? "bg-pi-accent text-white"
                      : "border border-pi-border-muted bg-transparent"
                  }`}
                >
                  {selected && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
                <span className="flex-1">{option}</span>
              </button>
            );
          })}
          {isMultiSelect && selectedOptions.length > 0 && (
            <div className="text-[11px] text-pi-text-dim pt-1">
              已选 {selectedOptions.length} 项
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="输入回复..."
            rows={2}
            autoFocus
            className="w-full resize-none rounded-xl border border-pi-border-muted bg-pi-bg-soft px-4 py-3 text-[13px] leading-6 text-pi-text outline-none placeholder-pi-text-dim focus:border-pi-border-strong"
          />
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          onClick={handleSubmit}
          disabled={hasOptions ? selectedOptions.length === 0 : !textInput.trim()}
          className="pi-btn-gradient rounded-xl px-5 py-2 text-[13px] font-medium disabled:opacity-50"
        >
          提交
        </button>
      </div>
    </div>
  );
}
