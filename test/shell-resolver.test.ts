import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readShellPath } from "../src/main/shell-resolver";
import { existsSync, readFileSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import os from "os";

// We can't import the real WorkspaceManager which depends on electron, so we
// test the shell resolver function in isolation.
//
// The function should:
// 1. Read ~/.pi/agent/settings.json shellPath if it exists
// 2. Fall back to process.env.SHELL if set
// 3. Fall back to OS-appropriate default:
//    - Windows: cmd.exe (or git-bash.exe if available at standard path)
//    - Darwin/Unix: /bin/zsh or /bin/bash
// 4. Return the resolved path or null (should never return null in production)

const mockSettingsPath = join(os.tmpdir(), "pi-desktop-test-settings-" + process.pid);

describe("readShellPath", () => {
  beforeEach(() => {
    // Clean any previous test settings
    if (existsSync(mockSettingsPath)) {
      rmSync(mockSettingsPath, { recursive: true, force: true });
    }
    mkdirSync(mockSettingsPath, { recursive: true });
    // Clear SHELL env so tests are deterministic
    delete process.env.SHELL;
  });

  afterEach(() => {
    if (existsSync(mockSettingsPath)) {
      rmSync(mockSettingsPath, { recursive: true, force: true });
    }
  });

  it("returns shellPath from settings.json when present", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(
      settingsFile,
      JSON.stringify({ shellPath: "C:/Program Files/Git/bin/bash.exe" }),
      "utf-8"
    );
    const result = readShellPath(mockSettingsPath);
    expect(result).toBe("C:/Program Files/Git/bin/bash.exe");
  });

  it("falls back to SHELL env when settings.json has no shellPath", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(
      settingsFile,
      JSON.stringify({ defaultProvider: "cloud-ai" }),
      "utf-8"
    );
    process.env.SHELL = "/usr/local/bin/fish";
    const result = readShellPath(mockSettingsPath);
    expect(result).toBe("/usr/local/bin/fish");
  });

  it("falls back to SHELL env when settings.json does not exist", () => {
    process.env.SHELL = "/bin/bash";
    const result = readShellPath(mockSettingsPath);
    expect(result).toBe("/bin/bash");
  });

  it("falls back to OS default when no settings.json and no SHELL", () => {
    const result = readShellPath(mockSettingsPath);
    if (process.platform === "win32") {
      // Windows should find git-bash.exe at standard path or fallback to cmd.exe
      expect(result).toMatch(/(bash\.exe|cmd\.exe)$/i);
    } else {
      // Unix should pick zsh or bash
      expect(result).toMatch(/(zsh|bash)$/);
    }
  });

  it("returns git-bash.exe on Windows when it exists at standard path", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(settingsFile, JSON.stringify({}), "utf-8");
    const result = readShellPath(mockSettingsPath);
    if (process.platform === "win32") {
      // On this machine, bash.exe exists at C:\Program Files\Git\bin\bash.exe
      // The resolver should prefer it (console binary) over git-bash.exe (GUI launcher)
      const gitBinBash = "C:\\Program Files\\Git\\bin\\bash.exe";
      if (existsSync(gitBinBash)) {
        expect(result).toBe(gitBinBash);
      }
    }
  });

  it("handles malformed settings.json gracefully", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(settingsFile, "{ not valid json", "utf-8");
    // Should not throw, should fall back to env or OS default
    const result = readShellPath(mockSettingsPath);
    expect(result).toBeTruthy();
    expect(typeof result).toBe("string");
  });

  it("returns a valid shell path when shellPath in settings is empty string", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(
      settingsFile,
      JSON.stringify({ shellPath: "" }),
      "utf-8"
    );
    const result = readShellPath(mockSettingsPath);
    // Empty shellPath should be treated as not set
    expect(result).toBeTruthy();
  });

  it("expands ~ to home directory", () => {
    const settingsFile = join(mockSettingsPath, "settings.json");
    writeFileSync(
      settingsFile,
      JSON.stringify({ shellPath: "~/bin/myshell" }),
      "utf-8"
    );
    const result = readShellPath(mockSettingsPath);
    expect(result).toBe(join(os.homedir(), "bin/myshell"));
  });
});
