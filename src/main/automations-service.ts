import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type {
  AutomationRecord,
  AutomationUpsertInput,
} from "../shared/types.js";

const AUTOMATIONS_ROOT = join(homedir(), ".codex", "automations");

function ensureAutomationsRoot(): void {
  mkdirSync(AUTOMATIONS_ROOT, { recursive: true });
}

function escapeTomlString(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function toAutomationFilePath(id: string): string {
  return join(AUTOMATIONS_ROOT, id, "automation.toml");
}

function parseStringField(source: string, key: string): string | null {
  const match = source.match(new RegExp(`^${key}\\s*=\\s*"([^"]*)"\\s*$`, "m"));
  return match ? match[1] : null;
}

function parseMultilineStringField(source: string, key: string): string | null {
  const match = source.match(
    new RegExp(`^${key}\\s*=\\s*"""([\\s\\S]*?)"""\\s*$`, "m")
  );
  return match ? match[1].replace(/\n$/, "") : null;
}

function parseArrayField(source: string, key: string): string[] {
  const match = source.match(new RegExp(`^${key}\\s*=\\s*\\[(.*?)\\]\\s*$`, "m"));
  if (!match) {
    return [];
  }

  return match[1]
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => value.replace(/^"/, "").replace(/"$/, ""));
}

function parseAutomationFile(id: string, path: string): AutomationRecord | null {
  try {
    const source = readFileSync(path, "utf8");
    const stats = statSync(path);
    return {
      id,
      name: parseStringField(source, "name") || id,
      prompt: parseMultilineStringField(source, "prompt") || "",
      kind:
        (parseStringField(source, "kind") as AutomationRecord["kind"] | null) ||
        "cron",
      status:
        (parseStringField(source, "status") as AutomationRecord["status"] | null) ||
        "ACTIVE",
      rrule: parseStringField(source, "rrule") || "",
      destination: parseStringField(source, "destination"),
      targetThreadId: parseStringField(source, "targetThreadId"),
      cwds: parseArrayField(source, "cwds"),
      executionEnvironment: parseStringField(source, "executionEnvironment"),
      model: parseStringField(source, "model"),
      reasoningEffort: parseStringField(source, "reasoningEffort"),
      localEnvironmentConfigPath: parseStringField(
        source,
        "localEnvironmentConfigPath"
      ),
      filePath: path,
      updatedAt: stats.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

function serializeAutomation(record: AutomationUpsertInput): string {
  const lines = [
    `name = "${escapeTomlString(record.name)}"`,
    `kind = "${record.kind}"`,
    `status = "${record.status}"`,
    `rrule = "${escapeTomlString(record.rrule)}"`,
  ];

  if (record.destination) {
    lines.push(`destination = "${escapeTomlString(record.destination)}"`);
  }
  if (record.targetThreadId) {
    lines.push(`targetThreadId = "${escapeTomlString(record.targetThreadId)}"`);
  }
  if (record.cwds && record.cwds.length > 0) {
    lines.push(
      `cwds = [${record.cwds
        .map((cwd) => `"${escapeTomlString(cwd)}"`)
        .join(", ")}]`
    );
  }
  if (record.executionEnvironment) {
    lines.push(
      `executionEnvironment = "${escapeTomlString(record.executionEnvironment)}"`
    );
  }
  if (record.model) {
    lines.push(`model = "${escapeTomlString(record.model)}"`);
  }
  if (record.reasoningEffort) {
    lines.push(
      `reasoningEffort = "${escapeTomlString(record.reasoningEffort)}"`
    );
  }
  if (record.localEnvironmentConfigPath) {
    lines.push(
      `localEnvironmentConfigPath = "${escapeTomlString(
        record.localEnvironmentConfigPath
      )}"`
    );
  }

  lines.push(`prompt = """${record.prompt.replace(/\r\n/g, "\n")}\n"""`);
  return `${lines.join("\n")}\n`;
}

function makeAutomationId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "automation"}-${Date.now().toString(36)}`;
}

export function listAutomations(): AutomationRecord[] {
  ensureAutomationsRoot();

  const records: AutomationRecord[] = [];
  for (const id of readdirSync(AUTOMATIONS_ROOT)) {
    const path = toAutomationFilePath(id);
    if (!existsSync(path)) {
      continue;
    }
    const record = parseAutomationFile(id, path);
    if (record) {
      records.push(record);
    }
  }

  return records.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function saveAutomation(input: AutomationUpsertInput): AutomationRecord {
  ensureAutomationsRoot();

  const id = input.id || makeAutomationId(input.name);
  const path = toAutomationFilePath(id);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, serializeAutomation(input));

  const record = parseAutomationFile(id, path);
  if (!record) {
    throw new Error("Failed to save automation.");
  }
  return record;
}

export function deleteAutomation(id: string): AutomationRecord[] {
  ensureAutomationsRoot();
  rmSync(join(AUTOMATIONS_ROOT, id), { recursive: true, force: true });
  return listAutomations();
}
