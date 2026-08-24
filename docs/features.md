# Pi Desktop 功能文档

## 1. 斜杠命令 (Slash Commands)

在输入框中输入 `/` 会弹出命令自动补全菜单，支持键盘导航（↑↓ 选择，Enter 执行，Esc 取消）。

### 内置命令 (22个)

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
| /compact | 压缩会话上下文 |
| /resume | 恢复其他会话 |
| /reload | 重新加载扩展和资源 |
| /quit | 退出 Pi Desktop |

### 插件命令

插件通过 `registerCommand()` 注册的命令也会出现在斜杠菜单中。命令在运行时动态获取，来源是 `AgentSession.extensionRunner.getCommands()`。

**oh-my-pi 插件命令：**
- /oh-my-pi:doctor — 诊断 oh-my-pi 配置
- /oh-my-pi:reload — 重新加载 oh-my-pi
- /oh-my-pi:setup — 初始化 oh-my-pi
- /oh-my-pi:status — 显示 oh-my-pi 状态

**命令路由：**
- /new → 新建对话弹窗
- /compact → 压缩上下文
- /settings, /plugins → 切换到插件视图
- /quit → 关闭窗口
- /help → 显示所有命令列表
- 其他命令 → 透传给 `window.pi.prompt(threadId, command)`，pi 的 AgentSession 原生处理

**注意：** 插件命令需要 settings.json 的 `extensions` 数组配置了插件扩展路径才能加载。

---

## 2. 缩放 (Zoom)

### 快捷键

| 快捷键 | 功能 |
|--------|------|
| Ctrl++ (或 Ctrl+=) | 放大 |
| Ctrl+- | 缩小 |
| Ctrl+0 | 重置为 100% |

### 鼠标滚轮

| 操作 | 功能 |
|------|------|
| Ctrl+滚轮 | 缩放界面 |
| 普通滚轮 | 原生页面滚动 |

### 持久化

缩放级别保存在 `localStorage`（键 `pi-desktop-zoom`），重启应用后自动恢复。

缩放范围：-1.5 到 3.0（对应 75% 到 400%），步长 0.2。

### 实现

- `src/renderer/hooks/useZoomShortcuts.ts` — 全局键盘和滚轮监听
- `document.body.style.zoom` CSS 属性

---

## 3. @ 文件引用 (@ File Linking)

在输入框中输入 `@` 会触发文件模糊搜索，支持键盘导航（↑↓ 选择，Enter 插入，Esc 取消）。

### 使用方法

1. 输入 `@` 开始搜索
2. 继续输入文件名片段过滤结果（如 `@src` 匹配包含 "src" 的文件）
3. 选择文件后，`@完整路径` 自动插入到输入框
4. 发送消息时，pi 命令行原生解析 `@file` 语法并将文件内容附加到上下文

### 搜索范围

- 当前项目目录 (`thread.cwd`)
- 最大深度 5 层
- 忽略目录：`node_modules`, `.git`, `dist`, `out`, `.next`, `__pycache__`, `.cache`
- 返回最多 10 个匹配结果

### 实现

- `src/shared/types.ts` — IPC 常量 `WORKSPACE_SEARCH_FILES`
- `src/main/workspace-manager.ts` — `searchFiles(cwd, query)` 递归扫描
- `src/main/ipc-handlers.ts` — IPC 处理器
- `src/preload/index.ts` — `searchFiles()` API
- `src/renderer/components/layout/InputBar.tsx` — `@` 检测 + 下拉搜索 UI

---

## 4. 已知问题与注意事项

### 插件命令不显示

**症状：** 斜杠菜单中只有内置命令，没有插件命令（如 /oh-my-pi:doctor）。

**原因：** `getSlashCommands()` 调用了不存在的 `thread.session.getExtensions()` 方法。

**修复：** 使用 `thread.session.extensionRunner.getCommands()` 获取插件注册的命令。

**验证：** 在 Electron 中输入 `/`，应显示 22 个内置命令 + 4 个 oh-my-pi 命令。

### BUILTIN_SLASH_COMMANDS 导入错误

**症状：** Electron 启动时报 `ERR_MODULE_NOT_FOUND`，窗口显示 Error。

**原因：** `BUILTIN_SLASH_COMMANDS` 未从 `@earendil-works/pi-coding-agent` 包主入口导出，只在 `dist/core/slash-commands.js` 中定义。

**修复：** 在 `workspace-manager.ts` 中定义本地常量（22个命令），不从包导入。

**注意：** 如果上游包将来重新导出该符号，可恢复导入并删除本地常量。
