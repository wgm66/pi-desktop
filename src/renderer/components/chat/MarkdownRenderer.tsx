import { useEffect, useState } from "react";
import { codeToHtml } from "shiki";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";

interface Props {
  content: string;
}

function CodeBlock({
  lang,
  code,
}: {
  lang: string;
  code: string;
}) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    codeToHtml(code, {
      lang: lang || "text",
      theme: "andromeeda",
    })
      .then((next) => {
        if (!cancelled) {
          setHtml(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHtml(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, lang]);

  return (
    <div className="pi-glow-surface my-5 overflow-hidden rounded-[22px] border border-pi-border-muted bg-[linear-gradient(180deg,rgba(16,19,31,0.98),rgba(11,13,23,0.96))]">
      <div className="flex items-center justify-between border-b border-pi-border-muted/80 bg-[linear-gradient(180deg,rgba(26,30,48,0.88),rgba(17,20,31,0.94))] px-4 py-2.5">
        <span className="text-[10px] uppercase tracking-[0.2em] text-pi-accent-subtle/90">
          {lang || "text"}
        </span>
        <span className="h-2 w-2 rounded-full bg-pi-accent shadow-[0_0_16px_rgba(88,166,255,0.9)]" />
      </div>
      {html ? (
        <div
          className="pi-shiki overflow-x-auto px-4 py-4"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className="overflow-x-auto px-4 py-4">
          <code className="text-[13px] font-mono leading-7 text-pi-text">{code}</code>
        </pre>
      )}
    </div>
  );
}

const INLINE_CODE_PALETTE = [
  // cyan
  "rounded-md border border-[rgba(120,220,255,0.4)] bg-[rgba(30,88,128,0.32)] px-1.5 py-0.5 text-[12px] font-mono text-[#a8ecff] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(88,200,255,0.14)]",
  // pink / magenta
  "rounded-md border border-[rgba(255,140,220,0.42)] bg-[rgba(112,36,92,0.32)] px-1.5 py-0.5 text-[12px] font-mono text-[#ffc2ec] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(255,125,224,0.16)]",
  // violet
  "rounded-md border border-[rgba(182,142,255,0.42)] bg-[rgba(72,46,128,0.32)] px-1.5 py-0.5 text-[12px] font-mono text-[#dcc3ff] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(155,110,255,0.16)]",
  // lime / green
  "rounded-md border border-[rgba(168,230,140,0.42)] bg-[rgba(44,82,44,0.32)] px-1.5 py-0.5 text-[12px] font-mono text-[#c6f5a4] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(130,220,120,0.14)]",
  // amber
  "rounded-md border border-[rgba(244,200,120,0.42)] bg-[rgba(110,70,20,0.3)] px-1.5 py-0.5 text-[12px] font-mono text-[#ffd995] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(240,185,95,0.14)]",
  // sky blue
  "rounded-md border border-[rgba(120,170,255,0.42)] bg-[rgba(28,54,120,0.32)] px-1.5 py-0.5 text-[12px] font-mono text-[#bcd3ff] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_0_14px_rgba(110,150,255,0.14)]",
];

function pickInlineCodeClass(children: React.ReactNode): string {
  const text = typeof children === "string" ? children : String(children ?? "");
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return INLINE_CODE_PALETTE[Math.abs(hash) % INLINE_CODE_PALETTE.length];
}

const components: Components = {
  h1: ({ children }) => (
    <h1 className="mb-4 mt-7 bg-[linear-gradient(118deg,#fbfdff_8%,#8fe3ff_34%,#72a6ff_56%,#d0a3ff_78%,#ffb8ea_96%)] bg-clip-text text-[28px] font-semibold tracking-[-0.035em] text-transparent">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-3 mt-6 bg-[linear-gradient(120deg,#eff8ff_6%,#83d8ff_36%,#92a7ff_68%,#d7b0ff_96%)] bg-clip-text text-[22px] font-semibold tracking-[-0.025em] text-transparent">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-5 bg-[linear-gradient(120deg,#dff7ff_10%,#8fcbff_48%,#c2a6ff_100%)] bg-clip-text text-[17px] font-semibold text-transparent">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 text-[15px] leading-7 text-[#edf5ff] [text-shadow:0_0_12px_rgba(83,120,255,0.04)] last:mb-0">
      {children}
    </p>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      className="font-medium text-[#7fd7ff] underline decoration-[rgba(111,201,255,0.35)] underline-offset-4 transition-colors hover:text-[#d7c0ff]"
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1.5 pl-5 text-[15px] text-[#edf1ff]">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1.5 pl-5 text-[15px] text-[#edf1ff]">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-7">{children}</li>,
  code: ({ className, children }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      const lang = className?.replace("language-", "") || "";
      return <CodeBlock lang={lang} code={String(children).replace(/\n$/, "")} />;
    }
    return <code className={pickInlineCodeClass(children)}>{children}</code>;
  },
  pre: ({ children }) => <>{children}</>,
  blockquote: ({ children }) => (
    <blockquote className="my-5 border-l-2 border-[rgba(103,136,255,0.55)] pl-4 text-[#b5c1de] italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-pi-border-muted/80" />,
  table: ({ children }) => (
    <div className="overflow-x-auto my-2">
      <table className="border-collapse border border-pi-border-muted text-[14px]">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-pi-border-muted bg-pi-elevated px-3 py-2 text-left text-[12px] font-medium text-[#dbe5ff]">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-pi-border-muted px-3 py-2 text-[13px] text-[#edf1ff]">
      {children}
    </td>
  ),
};

export default function MarkdownRenderer({ content }: Props) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  );
}
