import { useState } from "react";
import type { ChatMessage } from "../../stores/workspace-store";
import { useWorkspaceStore } from "../../stores/workspace-store";

interface Props {
  message: ChatMessage;
  threadId: string;
}

export default function UserMessage({ message, threadId }: Props) {
  const text = message.content.find((c) => c.type === "text")?.text || "";
  const [hovered, setHovered] = useState(false);
  const deleteMessage = useWorkspaceStore((s) => s.deleteMessage);
  const rewindToMessage = useWorkspaceStore((s) => s.rewindToMessage);

  return (
    <div
      className="flex justify-end group"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex flex-col items-end gap-1">
        {hovered && (
          <div className="flex items-center gap-1 text-[11px] text-pi-text-dim">
            <button
              onClick={() => rewindToMessage(threadId, message.id)}
              className="rounded px-1.5 py-0.5 hover:bg-white/[0.06] hover:text-pi-text"
              title="撤回到此处（回退 session 到此消息）"
            >
              ↩ 撤回
            </button>
            <button
              onClick={() => deleteMessage(threadId, message.id)}
              className="rounded px-1.5 py-0.5 hover:bg-white/[0.06] hover:text-pi-text"
              title="删除（仅 UI，不影响 session 文件）"
            >
              ✕ 删除
            </button>
          </div>
        )}
        <div className="max-w-[78%] rounded-2xl border border-[rgba(106,130,255,0.16)] bg-[linear-gradient(180deg,rgba(34,38,57,0.94),rgba(22,24,37,0.94))] px-3.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.03),0_0_24px_rgba(73,92,255,0.08)]">
          <p className="text-[14px] whitespace-pre-wrap break-words leading-6 text-pi-text">{text}</p>
        </div>
      </div>
    </div>
  );
}
