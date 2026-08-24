import { existsSync, readFileSync } from "fs";
import { join } from "path";
import os from "os";

/**
 * Default shell paths per OS.
 * - Windows: prefer git-bash.exe at standard path, fallback to cmd.exe
 * - Darwin: /bin/zsh
 * - Linux/other: /bin/bash
 */
function getDefaultShell(): string {
  if (process.platform === "win32") {
    // Prefer bash.exe (console binary) over git-bash.exe (GUI launcher)
    // node-pty requires a console-mode executable, not a GUI launcher
    const gitBinBash = "C:\\Program Files\\Git\\bin\\bash.exe";
    if (existsSync(gitBinBash)) {
      return gitBinBash;
    }
    const gitUsrBash = "C:\\Program Files\\Git\\usr\\bin\\bash.exe";
    if (existsSync(gitUsrBash)) {
      return gitUsrBash;
    }
    // git-bash.exe is a GUI launcher, not suitable for PTY, but better than nothing
    const gitBash = "C:\\Program Files\\Git\\git-bash.exe";
    if (existsSync(gitBash)) {
      return gitBash;
    }
    // Fallback to PowerShell which always exists on Windows 10+
    const pwsh = "C:\\Program Files\\PowerShell\\7\\pwsh.exe";
    if (existsSync(pwsh)) {
      return pwsh;
    }
    // Final fallback to cmd.exe
    return "cmd.exe";
  }
  if (process.platform === "darwin") {
    return "/bin/zsh";
  }
  // Linux and other Unix-likes
  return "/bin/bash";
}

/**
 * Read shellPath from ~/.pi/agent/settings.json (or the given agent dir).
 * Resolution order:
 *   1. settings.json shellPath (if non-empty; ~ expanded to home)
 *   2. process.env.SHELL
 *   3. OS default
 */
export function readShellPath(agentDir: string): string {
  // 1. Try settings.json
  const settingsPath = join(agentDir, "settings.json");
  if (existsSync(settingsPath)) {
    try {
      const raw = readFileSync(settingsPath, "utf-8");
      const config = JSON.parse(raw) as { shellPath?: string };
      if (config && typeof config.shellPath === "string" && config.shellPath.trim() !== "") {
        // Expand ~ to home directory
        if (config.shellPath.startsWith("~")) {
          return join(os.homedir(), config.shellPath.slice(1));
        }
        return config.shellPath;
      }
    } catch {
      // Malformed settings.json - fall through to env/OS defaults
    }
  }

  // 2. Try SHELL env var
  if (process.env.SHELL && process.env.SHELL.trim() !== "") {
    return process.env.SHELL;
  }

  // 3. OS default
  return getDefaultShell();
}
