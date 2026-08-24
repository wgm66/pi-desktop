import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { useWorkspaceStore } from "../../stores/workspace-store";

interface Props {
  terminalId: string;
}

export default function TerminalSurface({ terminalId }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const lastBufferRef = useRef(0);
  const terminalState = useWorkspaceStore((state) => state.terminals[terminalId]);
  const hydrateTerminal = useWorkspaceStore((state) => state.hydrateTerminal);

  useEffect(() => {
    window.pi.getTerminalState(terminalId).then(hydrateTerminal).catch(console.error);
  }, [hydrateTerminal, terminalId]);

  useEffect(() => {
    if (!containerRef.current || terminalRef.current) return;

    const terminal = new Terminal({
      cursorBlink: true,
      fontFamily:
        '"SF Mono", "Monaco", "Menlo", "JetBrains Mono", monospace',
      fontSize: 12.5,
      lineHeight: 1.35,
      theme: {
        background: "#0b0b17",
        foreground: "#edf1ff",
        cursor: "#7fd7ff",
        cursorAccent: "#0b0b17",
        selectionBackground: "rgba(139,92,246,0.35)",
        black: "#161b2c",
        red: "#ff7db3",
        green: "#7de2a2",
        yellow: "#f6c76a",
        blue: "#7fb4ff",
        magenta: "#d7a8ff",
        cyan: "#7fe4ff",
        white: "#dfe5ff",
        brightBlack: "#5a617a",
        brightRed: "#ff9ecb",
        brightGreen: "#9ff0b8",
        brightYellow: "#ffd28a",
        brightBlue: "#a0ccff",
        brightMagenta: "#e7c3ff",
        brightCyan: "#a8eeff",
        brightWhite: "#f5f7ff",
      },
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerRef.current);
    terminal.onData((data) => {
      window.pi.terminalInput(terminalId, data);
    });

    terminalRef.current = terminal;
    fitRef.current = fitAddon;

    const resize = () => {
      fitAddon.fit();
      window.pi.terminalResize(terminalId, terminal.cols, terminal.rows);
    };

    resize();
    const observer = new ResizeObserver(() => resize());
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      terminal.dispose();
      terminalRef.current = null;
      fitRef.current = null;
      lastBufferRef.current = 0;
    };
  }, [terminalId]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal || !terminalState) return;

    if (terminalState.buffer.length < lastBufferRef.current) {
      terminal.reset();
      terminal.write(terminalState.buffer);
      lastBufferRef.current = terminalState.buffer.length;
      return;
    }

    const nextChunk = terminalState.buffer.slice(lastBufferRef.current);
    if (nextChunk) {
      terminal.write(nextChunk);
      lastBufferRef.current = terminalState.buffer.length;
    }
  }, [terminalState]);

  return <div ref={containerRef} className="h-full w-full rounded-b-2xl overflow-hidden" />;
}
