import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GitDiff, GitState, GitBranch, GitFileStatus } from "../shared/types.js";

const execFileAsync = promisify(execFile);

async function runGit(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 10,
  });
  return stdout.trimEnd();
}

export async function getGitState(cwd: string): Promise<GitState> {
  try {
    const [repoRoot, statusOutput, branchOutput] = await Promise.all([
      runGit(["rev-parse", "--show-toplevel"], cwd),
      runGit(["status", "--porcelain=v1", "-b"], cwd),
      runGit(
        ["for-each-ref", "--format=%(refname:short)\t%(HEAD)", "refs/heads"],
        cwd
      ),
    ]);

    const statusLines = statusOutput.split("\n").filter(Boolean);
    const branchLine = statusLines[0] || "";
    const branch = branchLine.startsWith("## ")
      ? branchLine.slice(3).split("...")[0]
      : null;

    const files: GitFileStatus[] = statusLines.slice(1).map((line) => {
      const indexStatus = line[0];
      const workingTreeStatus = line[1];
      const rawPath = line.slice(3).trim();
      const path = rawPath.includes(" -> ")
        ? rawPath.split(" -> ").at(-1) || rawPath
        : rawPath;

      return {
        path,
        indexStatus,
        workingTreeStatus,
        staged: indexStatus !== " " && indexStatus !== "?",
        unstaged: workingTreeStatus !== " ",
        untracked: indexStatus === "?" && workingTreeStatus === "?",
      };
    });

    const branches: GitBranch[] = branchOutput
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [name, head] = line.split("\t");
        return {
          name,
          current: head === "*",
        };
      });

    const stagedCount = files.filter((file) => file.staged).length;
    const unstagedCount = files.filter(
      (file) => file.unstaged || file.untracked
    ).length;

    return {
      repoRoot,
      branch,
      branches,
      files,
      stagedCount,
      unstagedCount,
      clean: files.length === 0,
    };
  } catch {
    return {
      repoRoot: null,
      branch: null,
      branches: [],
      files: [],
      stagedCount: 0,
      unstagedCount: 0,
      clean: true,
    };
  }
}

export async function getGitDiff(
  cwd: string,
  path?: string,
  cached = false
): Promise<GitDiff> {
  const args = ["diff"];
  if (cached) args.push("--cached");
  if (path) args.push("--", path);

  const diff = await runGit(args, cwd).catch(() => "");
  return {
    path: path || null,
    cached,
    diff,
  };
}

export async function stageFiles(cwd: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await runGit(["add", "--", ...paths], cwd);
}

export async function unstageFiles(cwd: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await runGit(["restore", "--staged", "--", ...paths], cwd);
}

export async function switchBranch(cwd: string, branch: string): Promise<void> {
  await runGit(["switch", branch], cwd);
}

export async function commitChanges(
  cwd: string,
  message: string
): Promise<void> {
  await runGit(["commit", "-m", message], cwd);
}
