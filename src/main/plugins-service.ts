import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import type {
  CreateSkillInput,
  PiCustomizationResource,
  PiCustomizationRoot,
  PiCustomizationScope,
  PiCustomizationSnapshot,
  PiPackageSummary,
  PiSkillDocument,
  PiUpdateSnapshot,
} from "../shared/types.js";

type PackageScope = "user" | "project";

interface SettingsFile {
  packages?: string[];
  lastChangelogVersion?: string;
}

interface PackageManifest {
  pi?: {
    skills?: string | string[];
    extensions?: string | string[];
    prompts?: string | string[];
    themes?: string | string[];
  };
}

interface ParsedPackageLine {
  source: string;
  scope: PackageScope;
  installedPath: string | null;
}

const APP_ROOT = resolve(process.cwd());
const APP_PACKAGE_JSON = join(APP_ROOT, "package.json");
const NODE_MODULES_HARNESS_PACKAGE = join(
  APP_ROOT,
  "node_modules",
  "@earendil-works",
  "pi-coding-agent",
  "package.json"
);

const PI_AGENT_ROOT = join(homedir(), ".pi", "agent");
const PI_SETTINGS_PATH = join(PI_AGENT_ROOT, "settings.json");
const PROJECT_PI_ROOT = join(APP_ROOT, ".pi");
const PROJECT_PI_SETTINGS_PATH = join(PROJECT_PI_ROOT, "settings.json");

const GLOBAL_AGENTS_ROOT = join(homedir(), ".agents");
const GLOBAL_SKILLS_ROOT = join(GLOBAL_AGENTS_ROOT, "skills");
const CODEX_HOME = join(homedir(), ".codex");
const CODEX_SKILLS_ROOT = join(CODEX_HOME, "skills");
const CODEX_AGENTS_ROOT = join(CODEX_HOME, "agents");

const SKILL_ROOTS: PiCustomizationRoot[] = [
  {
    label: "Pi Skills",
    path: join(PI_AGENT_ROOT, "skills"),
    scope: "user",
    editable: true,
  },
  {
    label: "Global Skills",
    path: GLOBAL_SKILLS_ROOT,
    scope: "shared",
    editable: true,
  },
  {
    label: "Codex Skills",
    path: CODEX_SKILLS_ROOT,
    scope: "shared",
    editable: true,
  },
  {
    label: "Project Skills",
    path: join(PROJECT_PI_ROOT, "skills"),
    scope: "project",
    editable: true,
  },
];

let latestHarnessCache: { fetchedAt: number; version: string | null } | null = null;

function readJsonFile<T>(path: string): T | null {
  try {
    if (!existsSync(path)) {
      return null;
    }
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

function resolvePiBinary(): string {
  if (process.platform === "win32") {
    const explicitPath = "G:\\pi-agent\\npm-global\\pi.cmd";
    if (existsSync(explicitPath)) {
      return explicitPath;
    }
  }
  return "pi";
}

function runCommand(command: string, args: string[]): string {
  const resolvedCommand = command === "pi" ? resolvePiBinary() : command;
  return execFileSync(resolvedCommand, args, {
    cwd: APP_ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  }).trim();
}

function safeRunCommand(command: string, args: string[]): string | null {
  try {
    return runCommand(command, args);
  } catch {
    return null;
  }
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function isInsidePath(path: string, root: string): boolean {
  const relativePath = relative(root, path);
  return relativePath === "" || (!relativePath.startsWith("..") && !relativePath.startsWith("/"));
}

function ensureEditablePath(path: string): void {
  const allowedRoots = SKILL_ROOTS.filter((root) => root.editable).map((root) => root.path);
  if (!allowedRoots.some((root) => isInsidePath(resolve(path), resolve(root)))) {
    throw new Error("That skill file is outside the editable skill roots.");
  }
}

function listImmediateFiles(
  root: string,
  extensions: string[]
): Array<{ name: string; path: string }> {
  if (!existsSync(root)) {
    return [];
  }

  return readdirSync(root)
    .map((entry) => join(root, entry))
    .filter((path) => {
      try {
        return statSync(path).isFile() && extensions.includes(extname(path));
      } catch {
        return false;
      }
    })
    .map((path) => ({ name: relative(root, path), path }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function walk(root: string, predicate: (path: string) => boolean): string[] {
  const results: string[] = [];
  if (!existsSync(root)) {
    return results;
  }

  const visit = (current: string) => {
    let entries: string[] = [];
    try {
      entries = readdirSync(current);
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(current, entry);
      let stats;
      try {
        stats = statSync(fullPath);
      } catch {
        continue;
      }

      if (stats.isDirectory()) {
        visit(fullPath);
        continue;
      }

      if (predicate(fullPath)) {
        results.push(fullPath);
      }
    }
  };

  visit(root);
  return results.sort((left, right) => left.localeCompare(right));
}

function describeSkill(path: string): string | null {
  try {
    const content = readFileSync(path, "utf8");
    const line = content
      .split(/\r?\n/)
      .map((entry) => entry.trim())
      .find((entry) => entry && !entry.startsWith("#"));
    return line || null;
  } catch {
    return null;
  }
}

function addResource(
  list: PiCustomizationResource[],
  seen: Set<string>,
  resource: Omit<PiCustomizationResource, "id">
): void {
  const normalizedPath = resolve(resource.path);
  if (seen.has(normalizedPath)) {
    return;
  }
  seen.add(normalizedPath);
  list.push({
    ...resource,
    id: normalizedPath,
  });
}

function listPackageResources(
  pkg: PiPackageSummary,
  seen: Set<string>
): PiCustomizationResource[] {
  if (!pkg.installedPath || !existsSync(pkg.installedPath)) {
    return [];
  }

  const resources: PiCustomizationResource[] = [];
  const manifest = readJsonFile<PackageManifest>(join(pkg.installedPath, "package.json"));
  const piManifest = manifest?.pi;

  const resolveManifestEntries = (entries: string | string[] | undefined, fallbackDir: string) => {
    const values = Array.isArray(entries) ? entries : entries ? [entries] : [];
    if (values.length === 0) {
      const fallback = join(pkg.installedPath!, fallbackDir);
      return existsSync(fallback) ? [fallback] : [];
    }

    return values
      .filter((value) => !value.includes("*") && !value.startsWith("!"))
      .map((value) => resolve(pkg.installedPath!, value))
      .filter((value) => existsSync(value));
  };

  const skillPaths = resolveManifestEntries(piManifest?.skills, "skills").flatMap((path) =>
    statSync(path).isDirectory()
      ? walk(path, (candidate) => candidate.endsWith("SKILL.md"))
      : path.endsWith(".md")
        ? [path]
        : []
  );

  for (const path of skillPaths) {
    addResource(resources, seen, {
      name: path.endsWith("SKILL.md") ? basename(dirname(path)) : basename(path, ".md"),
      path,
      type: "skill",
      scope: "package",
      source: pkg.source,
      packageSource: pkg.source,
      editable: false,
      description: describeSkill(path),
    });
  }

  const extensionPaths = resolveManifestEntries(piManifest?.extensions, "extensions").flatMap((path) =>
    statSync(path).isDirectory()
      ? listImmediateFiles(path, [".ts", ".js"]).map((entry) => entry.path)
      : [path]
  );

  for (const path of extensionPaths) {
    addResource(resources, seen, {
      name: basename(path),
      path,
      type: "extension",
      scope: "package",
      source: pkg.source,
      packageSource: pkg.source,
      editable: false,
      description: null,
    });
  }

  const promptPaths = resolveManifestEntries(piManifest?.prompts, "prompts").flatMap((path) =>
    statSync(path).isDirectory()
      ? listImmediateFiles(path, [".md"]).map((entry) => entry.path)
      : [path]
  );

  for (const path of promptPaths) {
    addResource(resources, seen, {
      name: basename(path, ".md"),
      path,
      type: "prompt",
      scope: "package",
      source: pkg.source,
      packageSource: pkg.source,
      editable: false,
      description: null,
    });
  }

  const themePaths = resolveManifestEntries(piManifest?.themes, "themes").flatMap((path) =>
    statSync(path).isDirectory()
      ? listImmediateFiles(path, [".json"]).map((entry) => entry.path)
      : [path]
  );

  for (const path of themePaths) {
    addResource(resources, seen, {
      name: basename(path, ".json"),
      path,
      type: "theme",
      scope: "package",
      source: pkg.source,
      packageSource: pkg.source,
      editable: false,
      description: null,
    });
  }

  return resources;
}

function readPackageSettings(path: string): SettingsFile {
  return readJsonFile<SettingsFile>(path) || {};
}

function parsePiList(): PiPackageSummary[] {
  const output = safeRunCommand("pi", ["list"]);
  if (!output) {
    return [];
  }

  const parsed: ParsedPackageLine[] = [];
  let scope: PackageScope = "user";

  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trimEnd();
    if (trimmed === "User packages:") {
      scope = "user";
      continue;
    }
    if (trimmed === "Project packages:") {
      scope = "project";
      continue;
    }

    const packageMatch = trimmed.match(/^\s{2}(.+)$/);
    const pathMatch = trimmed.match(/^\s{4}(.+)$/);

    if (pathMatch && parsed.length > 0) {
      parsed[parsed.length - 1].installedPath = pathMatch[1].trim();
      continue;
    }

    if (packageMatch) {
      parsed.push({
        source: packageMatch[1].trim(),
        scope,
        installedPath: null,
      });
    }
  }

  return parsed
    .map((entry) => ({
      source: entry.source.replace(/ \(filtered\)$/, ""),
      scope: entry.scope,
      installedPath: entry.installedPath,
      kind: entry.source.startsWith("npm:")
        ? "npm"
        : entry.source.startsWith("git:") ||
            entry.source.startsWith("https://") ||
            entry.source.startsWith("ssh://")
          ? "git"
          : "local",
      pinned: /@\S+$/.test(entry.source.replace(/^npm:/, "")),
    }))
    .sort((left, right) => left.source.localeCompare(right.source));
}

function listCustomizationResources(packages: PiPackageSummary[]): PiCustomizationResource[] {
  const resources: PiCustomizationResource[] = [];
  const seen = new Set<string>();

  for (const root of SKILL_ROOTS) {
    const files = walk(root.path, (candidate) => candidate.endsWith("SKILL.md"));
    for (const path of files) {
      addResource(resources, seen, {
        name: basename(dirname(path)),
        path,
        type: "skill",
        scope: root.scope,
        source: root.label,
        packageSource: null,
        editable: root.editable,
        description: describeSkill(path),
      });
    }
  }

  for (const [scope, source, rootPath] of [
    ["user", "Pi Extensions", join(PI_AGENT_ROOT, "extensions")],
    ["project", "Project Extensions", join(PROJECT_PI_ROOT, "extensions")],
  ] as const) {
    for (const file of listImmediateFiles(rootPath, [".ts", ".js"])) {
      addResource(resources, seen, {
        name: basename(file.path),
        path: file.path,
        type: "extension",
        scope,
        source,
        packageSource: null,
        editable: true,
        description: null,
      });
    }
  }

  for (const [scope, source, rootPath] of [
    ["user", "Pi Prompts", join(PI_AGENT_ROOT, "prompts")],
    ["project", "Project Prompts", join(PROJECT_PI_ROOT, "prompts")],
  ] as const) {
    for (const file of listImmediateFiles(rootPath, [".md"])) {
      addResource(resources, seen, {
        name: basename(file.path, ".md"),
        path: file.path,
        type: "prompt",
        scope,
        source,
        packageSource: null,
        editable: true,
        description: null,
      });
    }
  }

  for (const [scope, source, rootPath] of [
    ["user", "Pi Themes", join(PI_AGENT_ROOT, "themes")],
    ["project", "Project Themes", join(PROJECT_PI_ROOT, "themes")],
  ] as const) {
    for (const file of listImmediateFiles(rootPath, [".json"])) {
      addResource(resources, seen, {
        name: basename(file.path, ".json"),
        path: file.path,
        type: "theme",
        scope,
        source,
        packageSource: null,
        editable: true,
        description: null,
      });
    }
  }

  for (const path of [
    join(PI_AGENT_ROOT, "AGENTS.md"),
    join(GLOBAL_AGENTS_ROOT, "AGENTS.md"),
  ]) {
    if (!existsSync(path)) {
      continue;
    }
    addResource(resources, seen, {
      name: basename(path),
      path,
      type: "agent",
      scope: path.startsWith(PI_AGENT_ROOT) ? "user" : "shared",
      source: path.startsWith(PI_AGENT_ROOT) ? "Pi Agent" : "Global Agents",
      packageSource: null,
      editable: true,
      description: null,
    });
  }

  for (const root of [GLOBAL_AGENTS_ROOT, CODEX_AGENTS_ROOT]) {
    if (!existsSync(root)) {
      continue;
    }
    for (const file of readdirSync(root)) {
      if (!file.endsWith(".toml")) {
        continue;
      }
      const path = join(root, file);
      addResource(resources, seen, {
        name: basename(file, ".toml"),
        path,
        type: "agent",
        scope: "shared",
        source: root === GLOBAL_AGENTS_ROOT ? "Global Agents" : "Codex Agents",
        packageSource: null,
        editable: true,
        description: null,
      });
    }
  }

  for (const pkg of packages) {
    for (const resource of listPackageResources(pkg, seen)) {
      resources.push(resource);
    }
  }

  return resources.sort((left, right) => {
    if (left.type !== right.type) {
      return left.type.localeCompare(right.type);
    }
    if (left.scope !== right.scope) {
      return left.scope.localeCompare(right.scope);
    }
    return left.name.localeCompare(right.name);
  });
}

function readLocalPackageJsonVersion(path: string): string | null {
  const pkg = readJsonFile<{ version?: string }>(path);
  return pkg?.version || null;
}

function readDesktopHarnessDependencyVersion(): string | null {
  const pkg = readJsonFile<{ dependencies?: Record<string, string> }>(APP_PACKAGE_JSON);
  return pkg?.dependencies?.["@earendil-works/pi-coding-agent"] || null;
}

function getLatestHarnessVersion(): string | null {
  const now = Date.now();
  if (latestHarnessCache && now - latestHarnessCache.fetchedAt < 10 * 60 * 1000) {
    return latestHarnessCache.version;
  }

  const version = safeRunCommand("npm", ["view", "@earendil-works/pi-coding-agent", "version"]);
  latestHarnessCache = { fetchedAt: now, version };
  return version;
}

function buildUpdateSnapshot(packages: PiPackageSummary[]): PiUpdateSnapshot {
  const appPackage = readJsonFile<{ version?: string }>(APP_PACKAGE_JSON);
  const piSettings = readPackageSettings(PI_SETTINGS_PATH);
  const terminalVersion = safeRunCommand("pi", ["--version"]);
  const dependencyVersion = readDesktopHarnessDependencyVersion();
  const installedHarnessVersion = readLocalPackageJsonVersion(NODE_MODULES_HARNESS_PACKAGE);
  const latestHarnessVersion = getLatestHarnessVersion();

  return {
    appVersion: appPackage?.version || "0.0.0",
    harnessDependencyVersion: dependencyVersion,
    installedHarnessVersion,
    terminalVersion,
    latestHarnessVersion,
    desktopMatchesTerminal: Boolean(terminalVersion && installedHarnessVersion === terminalVersion),
    harnessMatchesLatest: latestHarnessVersion
      ? installedHarnessVersion === latestHarnessVersion
      : null,
    updateInstruction: terminalVersion
      ? `Sync desktop to pi ${terminalVersion}`
      : "Sync the desktop harness to the version installed in terminal.",
    packageCount: packages.length,
    lastChangelogVersion: piSettings.lastChangelogVersion || null,
  };
}

export function getPiCustomization(): PiCustomizationSnapshot {
  const packages = parsePiList();
  return {
    packages,
    resources: listCustomizationResources(packages),
    skillRoots: SKILL_ROOTS,
    update: buildUpdateSnapshot(packages),
  };
}

export function installPiPackage(
  source: string,
  scope: PackageScope
): PiCustomizationSnapshot {
  const args = scope === "project" ? ["install", source, "-l"] : ["install", source];
  runCommand("pi", args);
  return getPiCustomization();
}

export function removePiPackage(
  source: string,
  scope: PackageScope
): PiCustomizationSnapshot {
  const args = scope === "project" ? ["remove", source, "-l"] : ["remove", source];
  runCommand("pi", args);
  return getPiCustomization();
}

export function updatePiPackages(source?: string): PiCustomizationSnapshot {
  runCommand("pi", source ? ["update", source] : ["update"]);
  latestHarnessCache = null;
  return getPiCustomization();
}

export function readSkillFile(path: string): PiSkillDocument {
  return {
    path,
    content: readFileSync(path, "utf8"),
  };
}

export function saveSkillFile(path: string, content: string): PiSkillDocument {
  ensureEditablePath(path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  return {
    path,
    content,
  };
}

export function createSkillFile(input: CreateSkillInput): PiSkillDocument {
  const rootPath = resolve(input.rootPath);
  ensureEditablePath(join(rootPath, "placeholder"));
  mkdirSync(rootPath, { recursive: true });

  const slug = normalizeName(input.slug || input.name) || "new-skill";
  const skillDir = join(rootPath, slug);
  const skillPath = join(skillDir, "SKILL.md");
  if (existsSync(skillPath)) {
    throw new Error("A skill with that slug already exists.");
  }

  mkdirSync(skillDir, { recursive: true });
  const content =
    input.content ||
    `# ${input.name}\n\nDescribe when this skill should be used and the workflow it should follow.\n`;
  writeFileSync(skillPath, content, "utf8");
  return {
    path: skillPath,
    content,
  };
}

export function syncHarnessToVersion(version: string): PiCustomizationSnapshot {
  runCommand("npm", ["install", `@earendil-works/pi-coding-agent@${version}`]);
  latestHarnessCache = null;
  return getPiCustomization();
}
