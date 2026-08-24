import SuggestionCards from "./SuggestionCards";

interface Props {
  threadId: string;
}

export default function WelcomeHero({ threadId }: Props) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8">
      <div className="text-center mb-8">
        {/* Pi icon */}
        <div className="w-16 h-16 rounded-2xl bg-pi-card border border-pi-border-muted flex items-center justify-center mx-auto mb-6">
          <span className="text-3xl font-light text-pi-accent">&pi;</span>
        </div>

        <h1 className="text-2xl font-light text-pi-text mb-1">
          What can I help you build?
        </h1>
        <p className="text-sm text-pi-text-muted">
          Pi Desktop — your AI coding assistant
        </p>
      </div>

      <SuggestionCards threadId={threadId} />
    </div>
  );
}
