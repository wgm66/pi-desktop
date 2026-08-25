# Pi Desktop 功能文档

> 本文档描述 Pi Desktop Electron 应用的全部用户可见功能，供终端用户和二次开发者参考。

---

## 1. 斜杠命令 (Slash Commands)

在输入框中输入 `/` 会弹出命令自动补全菜单，支持键盘导航（↑↓ 选择，Enter 执行，Esc 取消）。

### 1.1 内置命令 (28+ 个)

| 命令 | 说明 |
|------|------|
| /settings | 打开设置菜单 |
| /model | 选择模型 |
| /scoped-models | 启用/禁用模型用于 Ctrl+P 切换 |
| /export | 导出会话 |
| /import | 导入并恢复会话 |
| /share | 分享会话为 GitHub gist |
| /copy | 复制最后的 AI 消息 |
| /name | 设置会话名称 |
| /session | 显示会话信息 |
| /changelog | 显示更新日志 |
| /hotkeys | 显示所有快捷键 |
| /fork | 从之前的消息创建分支 |
| /clone | 复制当前会话 |
| /tree | 导航会话树 |
| /trust | 保存项目信任决策 |
| /login | 配置提供商认证 |
| /logout | 移除提供商认证 |
| /new | 开始新会话 |
| /compact | 压缩会话上下文（支持自定义指令，详见 §5）|
| /resume | 恢复其他会话 |
| /reload | 重新加载扩展和资源 |
| /quit | 退出 Pi Desktop |
| /drop | 删除当前会话并开始新会话 |
| /rename | 重命名当前会话 |
| /move | 将会话移动到其他工作目录 |
| /branch | 从某条历史消息创建分支 |
| /handoff | 写结构化总结并结束当前轮次 |
| /btw | 临时旁路问题，不污染记录 |
| /retry | 重试上一次失败的 Agent 轮次 |
| /background | 分离 UI 并继续在后台运行 |
| /dump | 将会话记录复制到剪贴板 |
| /fast | 切换 OpenAI 服务层快速模式 |
| /loop | 切换循环模式 |
| /force | 强制下一轮使用指定工具 |
| /browser | 切换浏览器 headless/visible 模式 |
| /plan | 切换 Plan 模式 |
| /mcp | 管理 MCP 服务器 |
| /ssh | 管理 SSH 主机 |
| /memory | 查看/清除/重建记忆 |
| /marketplace | 管理 Marketplace 源和插件 |

### 1.2 插件命令

插件通过 `registerCommand()` 注册的命令也会出现在斜杠菜单中。命令在运行时动态获取，来源是 `AgentSession.extensionRunner.getCommands()`。

**oh-my-pi 插件命令示例：**
- `/oh-my-pi:doctor` — 诊断 oh-my-pi 配置
- `/oh-my-pi:reload` — 重新加载 oh-my-pi
- `/oh-my-pi:setup` — 初始化 oh-my-pi
- `/oh-my-pi:status` — 显示 oh-my-pi 状态

### 1.3 命令路由

| 命令 | 处理方式 |
|------|---------|
| /new | 弹出新建对话弹窗 |
| /compact | 本地解析指令参数，调用 `window.pi.compact(threadId, instructions)`（详见 §5）|
| /settings, /plugins | 切换到插件/设置视图 |
| /quit | 关闭窗口 |
| /help | 显示所有命令列表 |
| 其他 | 透传给 `window.pi.prompt(threadId, command)`，pi 的 AgentSession 原生处理 |

**注意：** 插件命令需要 `settings.json` 的 `extensions` 数组配置了插件扩展路径才能加载。

---

## 2. 缩放 (Zoom)

### 2.1 快捷键

| 快捷键 | 功能 |
|--------|------|
| Ctrl++ (或 Ctrl+=) | 放大 |
| Ctrl+- | 缩小 |
| Ctrl+0 | 重置为 100% |

### 2.2 鼠标滚轮

| 操作 | 功能 |
|------|------|
| Ctrl+滚轮 | 缩放界面 |
| 普通滚轮 | 原生页面滚动 |

### 2.3 持久化

缩放级别保存在 `localStorage`（键 `pi-desktop-zoom`），重启应用后自动恢复。

缩放范围：-1.5 到 3.0（对应 75% 到 400%），步长 0.2。

### 2.4 实现

- `src/renderer/hooks/useZoomShortcuts.ts` — 全局键盘和滚轮监听
- `document.body.style.zoom` CSS 属性

---

## 3. @ 文件引用 (@ File Linking)

在输入框中输入 `@` 会触发文件模糊搜索，支持键盘导航（↑↓ 选择，Enter 插入，Esc 取消）。

### 3.1 使用方法

1. 输入 `@` 开始搜索
2. 继续输入文件名片段过滤结果（如 `@src` 匹配包含 "src" 的文件）
3. 选择文件后，`@完整路径` 自动插入到输入框
4. 发送消息时，pi 命令行原生解析 `@file` 语法并将文件内容附加到上下文

### 3.2 搜索范围

- 当前项目目录 (`thread.cwd`)
- 最大深度 5 层
- 忽略目录：`node_modules`, `.git`, `dist`, `out`, `.next`, `__pycache__`, `.cache`
- 返回最多 10 个匹配结果

### 3.3 实现

- `src/shared/types.ts` — IPC 常量 `WORKSPACE_SEARCH_FILES`
- `src/main/workspace-manager.ts` — `searchFiles(cwd, query)` 递归扫描
- `src/main/ipc-handlers.ts` — IPC 处理器
- `src/preload/index.ts` — `searchFiles()` API
- `src/renderer/components/layout/InputBar.tsx` — `@` 检测 + 下拉搜索 UI

---

## 4. 消息显示与编辑

### 4.1 用户消息 (UserMessage)

用户消息显示在右侧，带有圆角气泡样式。鼠标悬停时显示两个操作按钮：

| 按钮 | 功能 | 说明 |
|------|------|------|
| ↩ 撤回 | `rewindToMessage(threadId, messageId)` | 回退 session 到此消息，通过 `window.pi.rewind(threadId, entryId)` 调用 pi 的 `navigateTree()` |
| ✕ 删除 | `deleteMessage(threadId, messageId)` | 仅从 UI 中删除，不影响 session 文件 |

**实现文件：**
- `src/renderer/components/chat/UserMessage.tsx`
- `src/renderer/stores/workspace-store.ts` — `deleteMessage` + `rewindToMessage` actions
- `src/main/workspace-manager.ts` — `rewind()` via `navigateTree()`
- IPC: `THREAD_REWIND`, `THREAD_DELETE_MESSAGE`

### 4.2 助手消息 (AssistantMessage)

助手消息支持多种内容块类型：

| 内容块 | 显示方式 |
|--------|----------|
| `thinking` | 折叠式思考块 (ThinkingBlock)，流式显示 |
| `toolCall` | 工具调用卡片 (ToolCall)，显示工具名、参数、结果 |
| `image` | 内联渲染 base64/URL 图片 |
| `text` | Markdown 渲染 (MarkdownRenderer)，流式时显示光标 |
| `usage` | 非流式时显示 token 数和费用 |

**图片渲染逻辑：**
- 优先使用 `image.base64` + `image.mimeType` 构造 data URL
- 回退到 `image.url` 或 `image.data`
- 用 `<img>` 标签内联显示，带圆角和边框

**实现文件：** `src/renderer/components/chat/AssistantMessage.tsx`

### 4.3 工具调用卡片 (ToolCall)

每个工具调用显示为可折叠卡片，包含：

- **图标 + 工具名**：bash/read/edit/write/grep/find/ls/look_at 等
- **参数摘要**：如 `$ npm run build`、`grep "pattern"`、文件路径
- **执行结果**：展开后显示完整结果
- **结果图片**：`extractResultImages()` 从结果中提取 `type: "image"` 内容块并渲染
- **look_at 摘要**：特殊处理 `look_at` 工具结果显示

**实现文件：** `src/renderer/components/chat/ToolCall.tsx`

### 4.4 工具结果卡片 (ToolResultCard)

`tool_result` 类型的消息渲染为独立的可折叠卡片，居中显示：

- 折叠时：显示 "工具结果" 标签 + 前 200 字符预览
- 展开时：Markdown 渲染完整结果
- 短结果（<200 字符）：默认展开

**实现文件：** `src/renderer/components/chat/ToolResultCard.tsx`

### 4.5 消息列表 (MessageList)

按时间顺序渲染所有消息，根据 `role` 字段分发：

| role | 渲染组件 |
|------|---------|
| `user` | `UserMessage` (传入 threadId 用于撤回/删除) |
| `assistant` | `AssistantMessage` |
| `tool_result` | `ToolResultCard` |
| `tool` | 跳过（已通过 AssistantMessage 的 ToolCall 渲染）|

**实现文件：** `src/renderer/components/chat/MessageList.tsx`

---

## 5. 上下文压缩 (Compaction)

### 5.1 手动压缩 `/compact`

**语法：** `/compact [可选指令]`

**示例：**
- `/compact` — 使用默认摘要 prompt
- `/compact summarize the key points` — 自定义摘要重点
- `/compact focus on file changes and decisions` — 自定义摘要方向

**行为：**

1. 解析 `/compact` 后的文本作为 `instructions` 参数
2. 调用 `window.pi.compact(threadId, instructions)`
3. workspace-manager 调用 `thread.session.compact(instructions)` 尝试原生压缩
4. **如果原生压缩抛出 "Already compacted" / "Nothing to compact" / "session too small"：**
   - **Fallback 模式**：构造 summary prompt，调用 `thread.session.prompt(summaryPrompt)` 让模型生成摘要
   - 返回 `{ summarized: true, method: "prompt_fallback" }`
   - 用户手动 compact 时**总能得到一个摘要**，不受 pi 的阈值限制
5. 如果 fallback 也失败，返回 `{ skipped: true, reason, fallbackError }`
6. InputBar 根据 `result.skipped` 显示 "Context is already minimal — nothing to compact."

**Fallback prompt 构造：**
- 有 instructions: `"Please summarize the entire conversation so far concisely. Focus on: ${instructions}. This summary will serve as a context compression reference."`
- 无 instructions: `"Please summarize the entire conversation so far concisely. Include key decisions, file changes, and pending tasks. This summary will serve as a context compression reference."`

**设计决策：** 不修改 pi 的 compaction 阈值（无法通过公开 API 绕过），而是用 `session.prompt()` fallback。fallback 只追加 user+assistant 消息对，不写入 compaction entry，不影响 pi 的 session tree 结构。

**实现文件：**
- `src/renderer/components/layout/InputBar.tsx` — `/compact` 解析 + 调用
- `src/main/workspace-manager.ts` L494-518 — `compact()` fallback 逻辑

### 5.2 自动压缩配置 (Auto-compaction Settings)

在右侧面板的 **"上下文" (Context) 标签页** 中，Compaction section 下有 "Auto-compaction" 子区域，包含以下控件：

| 控件 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| Enable auto-compaction | checkbox | checked | 启用/禁用 pi 的自动压缩 |
| Reserve tokens (auto trigger threshold) | number input | 16384 | 自动压缩触发阈值：当 `contextTokens > contextWindow - reserveTokens` 时触发 |
| Keep recent tokens (uncompressed tail) | number input | 20000 | 保留最近的 token 数不压缩 |
| Save settings | button | — | 保存到 settings.json |

**约束：**
- 输入最小值 1024，步长 1024
- 保存时按钮显示 "Saving..." 并禁用
- 保存成功后显示提示："Changes apply to new sessions. Restart Pi for existing sessions."

**配置文件：** `C:\Users\<用户>\.pi\agent\settings.json`
```json
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  }
}
```

**pi 的阈值机制（不可修改，仅参考）：**
- `shouldCompact(contextTokens, contextWindow, settings)` — compaction.js:160-163
- `findCutPoint(entries, startIndex, endIndex, keepRecentTokens)` — compaction.js:308-323
- `prepareCompaction(pathEntries, settings)` — compaction.js:492-558
- 修改 settings.json 后需重启会话生效（pi 在会话启动时读取配置）

**实现文件：**
- `src/shared/types.ts` L31-32 — `THREAD_GET_COMPACTION_SETTINGS` + `THREAD_SET_COMPACTION_SETTINGS`
- `src/main/ipc-handlers.ts` L91-96 — IPC handlers
- `src/preload/index.ts` L51-54 — `getCompactionSettings()` + `setCompactionSettings()` API
- `src/main/workspace-manager.ts` L1226-1258 — `getCompactionSettings()` + `setCompactionSettings()`
- `src/renderer/components/panels/RightPanel.tsx` L168-171, L241-251, L508-562 — UI

---

## 6. 子智能体与委托任务

### 6.1 子智能体调用 (Subagent)

oh-my-pi 插件的 `oh_my_pi_subagent` 工具允许主智能体调用子智能体。子智能体结果在聊天流中以 `[agent_name]` 前缀显示。

**已验证的子智能体：**
- `oracle` — 高质量推理顾问
- `librarian` — 外部文档搜索
- `explore` — 代码库探索
- `metis` — 预规划分析
- `momus` — 计划审查
- `multimodal-looker` — 多模态图像分析
- `sisyphus-junior` — 通用任务

**实现：** `oh-my-pi/dist/extension.js` 中 `createSubagentTool`，使用 `ctx.modelRegistry` + `ctx.setModel()` 设置子智能体模型。

### 6.2 委托任务 (Delegate Task)

`oh_my_pi_delegate_task` 工具允许主智能体将任务委托给子智能体。委托结果以 "Delegated to" 前缀显示。

**实现：** `oh-my-pi/dist/extension.js` 中 `createDelegateTaskTool`，使用 `pi.sendUserMessage(content, {deliverAs: "followUp"})` 发送委托结果。

### 6.3 多模态图像分析 (multimodal-looker)

`look_at` 工具返回图像内容块（base64 + mimeType），并通过 `ctx.setModel()` 自动切换到多模态模型（cloud-ai/qwen-3.7-plus）。

---

## 7. 自动继续 (Auto-continue)

当模型因 `stopReason: "length"` 结束轮次时，oh-my-pi 插件自动继续轮次，无需用户手动干预。

- **最大自动继续次数**：5000（可在 oh-my-pi.jsonc 配置）
- **触发条件**：仅 `stopReason === "length"`，其他原因不自动继续
- **系统提示标记**：`[[CONTINUE]]` 注入到 behavior section
- **计数器**：通过 Doctor 报告查看自动继续次数

**实现：** `oh-my-pi/dist/extension.js` 的 `turn_end` + `agent_end` 钩子。

---

## 8. 撤回与删除 (Rewind & Delete)

### 8.1 撤回到消息 (Rewind)

鼠标悬停在用户消息上，点击 "↩ 撤回" 按钮：
1. 从 ChatMessage 获取 `entryId`
2. 如果没有 `entryId`，通过消息内容匹配查找
3. 调用 `window.pi.rewind(threadId, entryId)`
4. workspace-manager 调用 `thread.session.navigateTree(targetEntryId)` 回退 session
5. 更新 `thread.lastUpdated` 并 emit workspace 更新

### 8.2 删除消息 (Delete)

鼠标悬停在用户消息上，点击 "✕ 删除" 按钮：
- 仅从 UI 的消息列表中移除，不影响 session 文件
- 用于清理 UI 中的错误消息或重复消息

**IPC 常量：** `THREAD_REWIND`, `THREAD_DELETE_MESSAGE`, `THREAD_GET_SESSION_ENTRIES`

---

## 9. 已知问题与注意事项

### 9.1 插件命令不显示

**症状：** 斜杠菜单中只有内置命令，没有插件命令（如 /oh-my-pi:doctor）。

**原因：** `getSlashCommands()` 调用了不存在的 `thread.session.getExtensions()` 方法。

**修复：** 使用 `thread.session.extensionRunner.getCommands()` 获取插件注册的命令。

**验证：** 在 Electron 中输入 `/`，应显示内置命令 + oh-my-pi 命令。

### 9.2 BUILTIN_SLASH_COMMANDS 导入错误

**症状：** Electron 启动时报 `ERR_MODULE_NOT_FOUND`，窗口显示 Error。

**原因：** `BUILTIN_SLASH_COMMANDS` 未从 `@earendil-works/pi-coding-agent` 包主入口导出，只在 `dist/core/slash-commands.js` 中定义。

**修复：** 在 `workspace-manager.ts` 中定义本地常量，不从包导入。

**注意：** 如果上游包将来重新导出该符号，可恢复导入并删除本地常量。

### 9.3 compact 显示 "Already compacted"

**症状：** 输入 `/compact` 后显示 "Context is already minimal — nothing to compact."

**原因：** pi 的 `session.compact()` 在会话已压缩或上下文不足时抛出错误。

**修复：** workspace-manager 的 `compact()` 方法现在会 fallback 到 `session.prompt()` 生成摘要，手动 compact 总是返回结果（详见 §5.1）。

### 9.4 cloud-ai 模型 malformed tool call

**症状：** 子智能体调用偶尔返回 "malformed tool call"。

**原因：** cloud-ai 模型非确定性输出格式问题，非代码 bug。

**缓解：** 重试即可。

---

## 10. 配置文件

### 10.1 settings.json

**路径：** `C:\Users\<用户>\.pi\agent\settings.json`

```json
{
  "defaultProvider": "cloud-ai",
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  },
  "extensions": [
    "C:\\Users\\<用户>\\.pi\\agent\\npm\\node_modules\\oh-my-pi\\dist\\extension.js",
    "C:\\Users\\<用户>\\.pi\\agent\\npm\\node_modules\\pi-context-tools\\extensions\\index.js",
    "C:\\Users\\<用户>\\.pi\\agent\\npm\\node_modules\\pi-acm\\dist\\index.js"
  ]
}
```

### 10.2 oh-my-pi.jsonc

**路径：** `C:\Users\<用户>\.pi\oh-my-pi.jsonc`

配置子智能体模型映射、自动继续次数等。

### 10.3 缩放级别

**存储：** `localStorage` 键 `pi-desktop-zoom`

---

## 11. CDP 调试

Pi Desktop 支持通过 Chrome DevTools Protocol (CDP) 进行远程调试。

### 11.1 启动方式

```bash
electron.exe out/main/index.js --enable-logging --remote-debugging-port=9225
```

### 11.2 CDP 端点

- 页面列表：`http://localhost:9225/json`
- WebSocket：`ws://localhost:9225/devtools/page/<pageId>`

### 11.3 常用调试操作

| 操作 | CDP 方法 |
|------|----------|
| 执行 JS | `Runtime.evaluate` (returnByValue: true) |
| 截图 | `Page.captureScreenshot` |
| 获取线程列表 | `window.pi.getWorkspace()` |
| 调用 compact | `window.pi.compact(threadId, instructions)` |
| 读写 compaction 配置 | `window.pi.getCompactionSettings()` / `setCompactionSettings()` |
| 发送 prompt | `window.pi.prompt(threadId, text)` |

---

## 12. 架构概览

```
pi-desktop/src/
├── src/
│   ├── main/           # Electron 主进程
│   │   ├── workspace-manager.ts   # 会话管理、compact、rewind、compaction settings
│   │   └── ipc-handlers.ts        # IPC 处理器
│   ├── preload/        # preload 脚本
│   │   └── index.ts              # window.pi API 暴露
│   ├── renderer/       # React 渲染进程
│   │   ├── components/
│   │   │   ├── chat/              # 消息组件
│   │   │   │   ├── UserMessage.tsx       # 用户消息 + 撤回/删除
│   │   │   │   ├── AssistantMessage.tsx  # 助手消息 + 图片渲染
│   │   │   │   ├── ToolCall.tsx          # 工具调用卡片 + 结果图片
│   │   │   │   ├── ToolResultCard.tsx    # tool_result 独立卡片
│   │   │   │   ├── ThinkingBlock.tsx     # 思考块
│   │   │   │   └── MarkdownRenderer.tsx  # Markdown 渲染
│   │   │   ├── layout/
│   │   │   │   └── InputBar.tsx          # 输入框 + /compact 解析
│   │   │   └── panels/
│   │   │       └── RightPanel.tsx        # 右侧面板 + Auto-compaction UI
│   │   └── stores/
│   │       └── workspace-store.ts       # Zustand 状态管理
│   └── shared/
│       └── types.ts                     # IPC 常量 + 共享类型
└── docs/
    └── features.md                      # 本文档
```

### 关键依赖

- `@earendil-works/pi-coding-agent` ^0.84.2 — pi 核心
- `electron` ^41.2.0 — 桌面框架
- `react` ^19.2.5 — UI 框架
- `zustand` ^5.0.12 — 状态管理
- `react-markdown` ^10.1.0 — Markdown 渲染
- `shiki` ^4.0.2 — 代码高亮
- `@xterm/xterm` ^6.0.0 — 终端
- `node-pty` ^1.1.0 — PTY

### 模型配置

| 模型 | 用途 |
|------|------|
| cloud-ai/glm-5.2 | 主模型（文本推理）|
| cloud-ai/qwen-3.7-plus | 多模态模型（图像分析）|
