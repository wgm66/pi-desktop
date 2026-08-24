import { useWorkspaceStore } from "../../stores/workspace-store";

const SUGGESTIONS = [
  {
    icon: "search",
    title: "Explore this codebase",
    prompt: "Give me an overview of this codebase. What are the main files, technologies, and architecture?",
  },
  {
    icon: "bug",
    title: "Fix a bug",
    prompt: "Help me debug and fix a bug. I'll describe the issue.",
  },
  {
    icon: "code",
    title: "Write new code",
    prompt: "Help me write new code. What would you like me to build?",
  },
  {
    icon: "refactor",
    title: "Refactor code",
    prompt: "Help me refactor and improve existing code. Which file should we start with?",
  },
];

interface Props {
  threadId: string;
}

export default function SuggestionCards({ threadId }: Props) {
  const addUserMessage = useWorkspaceStore((state) => state.addUserMessage);

  const handleClick = async (prompt: string) => {
    addUserMessage(threadId, prompt);
    try {
      await window.pi.prompt(threadId, prompt);
    } catch (err) {
      console.error("Failed to send suggestion:", err);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-3 max-w-lg w-full">
      {SUGGESTIONS.map((s) => (
        <button
          key={s.title}
          onClick={() => handleClick(s.prompt)}
          className="text-left p-4 rounded-xl bg-pi-card border border-pi-border-muted hover:border-pi-accent/40 hover:bg-pi-info transition-all group"
        >
          <div className="text-lg mb-2">
            {s.icon === "search" && "🔍"}
            {s.icon === "bug" && "🐛"}
            {s.icon === "code" && "💻"}
            {s.icon === "refactor" && "🔧"}
          </div>
          <p className="text-sm text-pi-text group-hover:text-pi-accent transition-colors">
            {s.title}
          </p>
        </button>
      ))}
    </div>
  );
}
