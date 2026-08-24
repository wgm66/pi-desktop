import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readShellPath } from "../src/main/shell-resolver";
import { existsSync, mkdirSync, writeFileSync, rmSync } from "fs";
import { join } from "path";
import os from "os";

const mockAgentDir = join(os.tmpdir(), "pi-desktop-test-agent-" + process.pid);

describe("readShellPath - comprehensive scenarios", () => {
  beforeEach(() => {
    if (existsSync(mockAgentDir)) {
      rmSync(mockAgentDir, { recursive: true, force: true });
    }
    mkdirSync(mockAgentDir, { recursive: true });
    delete process.env.SHELL;
  });

  afterEach(() => {
    if (existsSync(mockAgentDir)) {
      rmSync(mockAgentDir, { recursive: true, force: true });
    }
  });

  describe("settings.json shellPath resolution", () => {
    it("returns shellPath with forward slashes as-is", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "C:/Program Files/Git/git-bash.exe" }),
        "utf-8"
      );
      expect(readShellPath(mockAgentDir)).toBe("C:/Program Files/Git/git-bash.exe");
    });

    it("returns shellPath with backslashes as-is", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "C:\\Program Files\\Git\\git-bash.exe" }),
        "utf-8"
      );
      expect(readShellPath(mockAgentDir)).toBe("C:\\Program Files\\Git\\git-bash.exe");
    });

    it("expands ~ to home directory", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "~/bin/myshell" }),
        "utf-8"
      );
      expect(readShellPath(mockAgentDir)).toBe(join(os.homedir(), "bin/myshell"));
    });

    it("treats empty string shellPath as unset", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "" }),
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
      expect(result).not.toBe("");
    });

    it("treats whitespace-only shellPath as unset", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "   " }),
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
      expect(result).not.toBe("   ");
    });
  });

  describe("SHELL env fallback", () => {
    it("uses SHELL env when settings.json has no shellPath", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ defaultProvider: "cloud-ai" }),
        "utf-8"
      );
      process.env.SHELL = "/usr/local/bin/fish";
      expect(readShellPath(mockAgentDir)).toBe("/usr/local/bin/fish");
    });

    it("uses SHELL env when settings.json does not exist", () => {
      process.env.SHELL = "/bin/bash";
      expect(readShellPath(mockAgentDir)).toBe("/bin/bash");
    });

    it("ignores empty SHELL env", () => {
      process.env.SHELL = "";
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
      expect(result).not.toBe("");
    });

    it("settings.json shellPath takes priority over SHELL env", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: "/bin/zsh" }),
        "utf-8"
      );
      process.env.SHELL = "/bin/bash";
      expect(readShellPath(mockAgentDir)).toBe("/bin/zsh");
    });
  });

  describe("OS default fallback", () => {
    it("returns cmd.exe or git-bash.exe on Windows when no settings and no SHELL", () => {
      const result = readShellPath(mockAgentDir);
      if (process.platform === "win32") {
        expect(result).toMatch(/(bash\.exe|cmd\.exe)$/i);
      } else {
        expect(result).toMatch(/(zsh|bash)$/);
      }
    });

    it("prefers bash.exe (console binary) on Windows when it exists", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({}),
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      if (process.platform === "win32") {
        // bash.exe is the console binary suitable for PTY; git-bash.exe is a GUI launcher
        const gitBinBash = "C:\\Program Files\\Git\\bin\\bash.exe";
        if (existsSync(gitBinBash)) {
          expect(result).toBe(gitBinBash);
        }
      }
    });
  });

  describe("malformed settings.json handling", () => {
    it("handles invalid JSON gracefully", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        "{ not valid json",
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
      expect(typeof result).toBe("string");
    });

    it("handles settings.json that is not an object", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        "[1, 2, 3]",
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
    });

    it("handles settings.json that is null", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        "null",
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
    });

    it("handles empty settings.json file", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        "",
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
    });

    it("handles settings.json with shellPath as number (wrong type)", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: 12345 }),
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
      expect(result).not.toBe("12345");
    });

    it("handles settings.json with shellPath as null", () => {
      writeFileSync(
        join(mockAgentDir, "settings.json"),
        JSON.stringify({ shellPath: null }),
        "utf-8"
      );
      const result = readShellPath(mockAgentDir);
      expect(result).toBeTruthy();
    });
  });

  describe("return type guarantee", () => {
    it("always returns a non-empty string", () => {
      // No settings, no SHELL
      const result = readShellPath(mockAgentDir);
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });
  });
});
