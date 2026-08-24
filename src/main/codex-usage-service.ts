import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { CodexUsageSnapshot, UsageMetricLine } from "../shared/types.js";

const execFileAsync = promisify(execFile);

const AUTH_FILE = "auth.json";
const KEYCHAIN_SERVICE = "Codex Auth";
const CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";
const REFRESH_URL = "https://auth.openai.com/oauth/token";
const USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const REFRESH_AGE_MS = 8 * 24 * 60 * 60 * 1000;

interface CodexAuthTokens {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  account_id?: string;
}

interface CodexAuthPayload {
  OPENAI_API_KEY?: string | null;
  tokens?: CodexAuthTokens;
  last_refresh?: string;
}

interface LoadedAuth {
  auth: CodexAuthPayload;
  authPath: string | null;
  source: "file" | "keychain";
}

interface RateLimitWindow {
  used_percent?: number;
  reset_at?: number;
  reset_after_seconds?: number;
  limit_window_seconds?: number;
}

interface WhamUsageResponse {
  plan_type?: string;
  rate_limit?: {
    primary_window?: RateLimitWindow;
    secondary_window?: RateLimitWindow;
  };
  additional_rate_limits?: Array<{
    limit_name?: string;
    rate_limit?: {
      primary_window?: RateLimitWindow;
      secondary_window?: RateLimitWindow;
    };
  }> | null;
  code_review_rate_limit?: {
    primary_window?: RateLimitWindow;
  } | null;
  credits?: {
    balance?: number;
  };
}

interface CcusageDailyEntry {
  date?: string;
  totalTokens?: number;
  totalCost?: number | null;
  costUSD?: number | null;
}

interface CcusageDailyResponse {
  daily: CcusageDailyEntry[];
}

interface PaceResult {
  status: "ahead" | "on-track" | "behind";
  projectedUsage: number;
}

const CCUSAGE_TTL_MS = 10 * 60 * 1000;
const PERIOD_SESSION_MS = 5 * 60 * 60 * 1000;
const PERIOD_WEEKLY_MS = 7 * 24 * 60 * 60 * 1000;

let ccusageCache:
  | {
      fetchedAt: number;
      data: CcusageDailyResponse | null;
    }
  | null = null;

function readHeaderNumber(value: string | null): number | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function titleCasePlan(plan: string | null | undefined): string | null {
  if (!plan) return null;
  const trimmed = plan.trim();
  if (!trimmed) return null;
  return trimmed
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function formatCountNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString()
    : rounded.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatFixedPrecisionNumber(value: number): string {
  return value.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

function formatCompactDuration(deltaMs: number): string | null {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return null;
  const totalSeconds = Math.floor(deltaMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (totalHours > 0) return `${totalHours}h ${minutes}m`;
  if (totalMinutes > 0) return `${totalMinutes}m`;
  return "<1m";
}

function fmtTokens(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const units = [
    { threshold: 1e9, divisor: 1e9, suffix: "B" },
    { threshold: 1e6, divisor: 1e6, suffix: "M" },
    { threshold: 1e3, divisor: 1e3, suffix: "K" },
  ];

  for (const unit of units) {
    if (abs >= unit.threshold) {
      const scaled = abs / unit.divisor;
      const formatted =
        scaled >= 10
          ? Math.round(scaled).toString()
          : scaled.toFixed(1).replace(/\.0$/, "");
      return `${sign}${formatted}${unit.suffix}`;
    }
  }

  return `${sign}${Math.round(abs)}`;
}

function joinPath(base: string, leaf: string): string {
  return `${base.replace(/[\\/]+$/, "")}/${leaf}`;
}

function readCodexHome(): string | null {
  const value = process.env.CODEX_HOME;
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function resolveAuthPaths(): string[] {
  const codexHome = readCodexHome();
  if (codexHome) {
    return [joinPath(codexHome, AUTH_FILE)];
  }

  return [
    join(homedir(), ".config", "codex", AUTH_FILE),
    join(homedir(), ".codex", AUTH_FILE),
  ];
}

function decodeHexUtf8(hex: string): string | null {
  try {
    const normalized = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
    if (!normalized || normalized.length % 2 !== 0) return null;
    if (!/^[0-9a-fA-F]+$/.test(normalized)) return null;

    const bytes = new Uint8Array(
      normalized.match(/.{1,2}/g)?.map((chunk) => parseInt(chunk, 16)) || []
    );
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return null;
  }
}

function tryParseAuthJson(text: string): CodexAuthPayload | null {
  try {
    return JSON.parse(text) as CodexAuthPayload;
  } catch {
    const decoded = decodeHexUtf8(text.trim());
    if (!decoded) return null;
    try {
      return JSON.parse(decoded) as CodexAuthPayload;
    } catch {
      return null;
    }
  }
}

function hasCodexAuth(auth: CodexAuthPayload | null): auth is CodexAuthPayload {
  if (!auth || typeof auth !== "object") return false;
  if (auth.tokens?.access_token) return true;
  if (auth.OPENAI_API_KEY) return true;
  return false;
}

async function loadAuthFromKeychain(): Promise<LoadedAuth | null> {
  if (process.platform !== "darwin") return null;

  try {
    const { stdout } = await execFileAsync("security", [
      "find-generic-password",
      "-s",
      KEYCHAIN_SERVICE,
      "-w",
    ]);
    const auth = tryParseAuthJson(stdout);
    if (!hasCodexAuth(auth)) return null;
    return { auth, authPath: null, source: "keychain" };
  } catch {
    return null;
  }
}

async function loadAuth(): Promise<LoadedAuth | null> {
  for (const authPath of resolveAuthPaths()) {
    if (!existsSync(authPath)) continue;
    try {
      const auth = tryParseAuthJson(readFileSync(authPath, "utf8"));
      if (!hasCodexAuth(auth)) continue;
      return { auth, authPath, source: "file" };
    } catch {
      // ignore unreadable auth files
    }
  }

  return loadAuthFromKeychain();
}

function saveAuth(loaded: LoadedAuth): void {
  if (loaded.source === "file" && loaded.authPath) {
    writeFileSync(loaded.authPath, JSON.stringify(loaded.auth, null, 2));
    return;
  }
}

function needsRefresh(auth: CodexAuthPayload, nowMs: number): boolean {
  if (!auth.last_refresh) return true;
  const lastMs = Date.parse(auth.last_refresh);
  if (!Number.isFinite(lastMs)) return true;
  return nowMs - lastMs > REFRESH_AGE_MS;
}

async function refreshToken(loaded: LoadedAuth): Promise<string | null> {
  const refreshTokenValue = loaded.auth.tokens?.refresh_token;
  if (!refreshTokenValue) return null;

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: CLIENT_ID,
    refresh_token: refreshTokenValue,
  });

  const response = await fetch(REFRESH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      detail || `Codex token refresh failed with HTTP ${response.status}`
    );
  }

  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
  };

  if (!payload.access_token) {
    throw new Error("Codex token refresh response was missing access_token.");
  }

  if (!loaded.auth.tokens) {
    loaded.auth.tokens = {};
  }
  loaded.auth.tokens.access_token = payload.access_token;
  if (payload.refresh_token) loaded.auth.tokens.refresh_token = payload.refresh_token;
  if (payload.id_token) loaded.auth.tokens.id_token = payload.id_token;
  loaded.auth.last_refresh = new Date().toISOString();

  try {
    saveAuth(loaded);
  } catch {
    // If persistence fails, we can still use the fresh in-memory token.
  }

  return payload.access_token;
}

function toIsoFromWindow(window: RateLimitWindow | undefined): string | null {
  if (!window) return null;
  if (typeof window.reset_at === "number") {
    return new Date(window.reset_at * 1000).toISOString();
  }
  if (typeof window.reset_after_seconds === "number") {
    return new Date(Date.now() + window.reset_after_seconds * 1000).toISOString();
  }
  return null;
}

function dayKeyFromDate(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  const day = parts.find((part) => part.type === "day")?.value ?? "00";
  return `${year}-${month}-${day}`;
}

function dayKeyFromUsageDate(rawDate: string | undefined): string | null {
  if (typeof rawDate !== "string") return null;
  const value = rawDate.trim();
  if (!value) return null;

  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const isoDatePrefixMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[Tt\s]|$)/);
  if (isoDatePrefixMatch) {
    return `${isoDatePrefixMatch[1]}-${isoDatePrefixMatch[2]}-${isoDatePrefixMatch[3]}`;
  }

  const compactMatch = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;

  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return dayKeyFromDate(new Date(ms));
}

function usageCostUsd(day: CcusageDailyEntry | null | undefined): number | null {
  if (!day || typeof day !== "object") return null;
  if (day.totalCost != null) {
    const totalCost = Number(day.totalCost);
    if (Number.isFinite(totalCost)) return totalCost;
  }
  if (day.costUSD != null) {
    const costUsd = Number(day.costUSD);
    if (Number.isFinite(costUsd)) return costUsd;
  }
  return null;
}

function costAndTokensLabel(data: { tokens: number; costUSD: number | null }): string {
  const parts: string[] = [];
  if (data.costUSD != null) parts.push(`$${data.costUSD.toFixed(2)}`);
  parts.push(`${fmtTokens(data.tokens)} tokens`);
  return parts.join(" · ");
}

async function queryTokenUsage(): Promise<CcusageDailyResponse | null> {
  if (ccusageCache && Date.now() - ccusageCache.fetchedAt < CCUSAGE_TTL_MS) {
    return ccusageCache.data;
  }

  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceStr = since.toISOString().slice(0, 10);
  const timezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  const env = { ...process.env };

  try {
    const { stdout } = await execFileAsync(
      "npx",
      [
        "-y",
        "@ccusage/codex@18.0.10",
        "daily",
        "--json",
        "--since",
        sinceStr,
        "--timezone",
        timezone,
      ],
      {
        env,
        timeout: 30_000,
        maxBuffer: 8 * 1024 * 1024,
      }
    );

    const data = JSON.parse(stdout) as CcusageDailyResponse;
    ccusageCache = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    ccusageCache = { fetchedAt: Date.now(), data: null };
    return null;
  }
}

function calculatePaceStatus(
  used: number,
  limit: number,
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number
): PaceResult | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    !Number.isFinite(nowMs)
  ) {
    return null;
  }

  if (limit <= 0 || periodDurationMs <= 0) return null;

  const periodStartMs = resetsAtMs - periodDurationMs;
  const elapsedMs = nowMs - periodStartMs;
  if (elapsedMs <= 0 || nowMs >= resetsAtMs) return null;
  if (used === 0) return { status: "ahead", projectedUsage: 0 };

  const usageRate = used / elapsedMs;
  const projectedUsage = usageRate * periodDurationMs;
  if (used >= limit) return { status: "behind", projectedUsage };

  const elapsedFraction = elapsedMs / periodDurationMs;
  if (elapsedFraction < 0.05) return null;

  if (projectedUsage <= limit * 0.8) {
    return { status: "ahead", projectedUsage };
  }
  if (projectedUsage <= limit) {
    return { status: "on-track", projectedUsage };
  }
  return { status: "behind", projectedUsage };
}

function calculateDeficit(
  used: number,
  limit: number,
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number
): number | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    !Number.isFinite(nowMs)
  ) {
    return null;
  }
  if (limit <= 0 || periodDurationMs <= 0) return null;

  const periodStartMs = resetsAtMs - periodDurationMs;
  const elapsedMs = nowMs - periodStartMs;
  if (elapsedMs <= 0 || nowMs >= resetsAtMs) return null;

  const elapsedFraction = elapsedMs / periodDurationMs;
  if (elapsedFraction < 0.05 && used < limit) return null;

  const expectedUsage = elapsedFraction * limit;
  const deficit = used - expectedUsage;
  return deficit > 0 ? deficit : null;
}

function buildProgressDetails(line: Extract<UsageMetricLine, { type: "progress" }>): {
  detailLeft?: string | null;
  detailRight?: string | null;
} {
  if (
    line.format.kind !== "percent" ||
    !line.resetsAt ||
    !Number.isFinite(line.periodDurationMs ?? Number.NaN)
  ) {
    return {};
  }

  const resetsAtMs = Date.parse(line.resetsAt);
  const periodDurationMs = line.periodDurationMs ?? null;
  if (!Number.isFinite(resetsAtMs) || !Number.isFinite(periodDurationMs)) return {};

  const nowMs = Date.now();
  const paceResult = calculatePaceStatus(
    line.used,
    line.limit,
    resetsAtMs,
    periodDurationMs,
    nowMs
  );
  const deficit = calculateDeficit(
    line.used,
    line.limit,
    resetsAtMs,
    periodDurationMs,
    nowMs
  );
  const detailLeft =
    deficit && deficit > 0 ? `${Math.round(deficit)}% short` : null;

  if (!paceResult || paceResult.status !== "behind") {
    return { detailLeft, detailRight: null };
  }

  const rate = paceResult.projectedUsage / periodDurationMs;
  if (rate <= 0) return { detailLeft, detailRight: null };
  const etaMs = ((line.limit - line.used) / rate);
  const remainingMs = resetsAtMs - nowMs;
  if (etaMs <= 0 || etaMs >= remainingMs) {
    return { detailLeft, detailRight: null };
  }

  const durationText = formatCompactDuration(etaMs);
  return {
    detailLeft,
    detailRight: durationText ? `Runs out in ${durationText}` : null,
  };
}

function pushDayUsageLine(lines: UsageMetricLine[], label: string, dayEntry: CcusageDailyEntry | null): void {
  const tokens = Number(dayEntry?.totalTokens) || 0;
  const cost = usageCostUsd(dayEntry);
  lines.push({
    type: "text",
    label,
    value: costAndTokensLabel({ tokens, costUSD: cost ?? 0 }),
  });
}

function pushProgressLine(
  lines: UsageMetricLine[],
  label: string,
  window: RateLimitWindow | undefined,
  fallbackDurationMs: number
): void {
  const used = Number(window?.used_percent);
  if (!Number.isFinite(used)) return;

  lines.push({
    type: "progress",
    label,
    used,
    limit: 100,
    format: { kind: "percent" },
    resetsAt: toIsoFromWindow(window),
    periodDurationMs:
      typeof window?.limit_window_seconds === "number"
        ? window.limit_window_seconds * 1000
        : fallbackDurationMs,
  });
}

async function fetchUsageSnapshot(
  accessToken: string,
  accountId?: string
): Promise<{ response: Response; data: WhamUsageResponse }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
    "User-Agent": "Pi Desktop",
  };
  if (accountId) {
    headers["ChatGPT-Account-Id"] = accountId;
  }

  const response = await fetch(USAGE_URL, { method: "GET", headers });
  if (!response.ok) {
    const error = new Error(`Codex usage request failed with HTTP ${response.status}.`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }

  const data = (await response.json()) as WhamUsageResponse;
  return { response, data };
}

function buildUsageLines(
  response: Response,
  data: WhamUsageResponse,
  tokenUsage: CcusageDailyResponse | null
): UsageMetricLine[] {
  const lines: UsageMetricLine[] = [];

  const headerPrimary = readHeaderNumber(
    response.headers.get("x-codex-primary-used-percent")
  );
  const headerSecondary = readHeaderNumber(
    response.headers.get("x-codex-secondary-used-percent")
  );
  const headerCredits = readHeaderNumber(
    response.headers.get("x-codex-credits-balance")
  );

  if (headerPrimary !== null) {
    lines.push({
      type: "progress",
      label: "Session",
      used: headerPrimary,
      limit: 100,
      format: { kind: "percent" },
      resetsAt: toIsoFromWindow(data.rate_limit?.primary_window),
      periodDurationMs: 5 * 60 * 60 * 1000,
    });
  } else {
    pushProgressLine(lines, "Session", data.rate_limit?.primary_window, 5 * 60 * 60 * 1000);
  }

  if (headerSecondary !== null) {
    lines.push({
      type: "progress",
      label: "Weekly",
      used: headerSecondary,
      limit: 100,
      format: { kind: "percent" },
      resetsAt: toIsoFromWindow(data.rate_limit?.secondary_window),
      periodDurationMs: 7 * 24 * 60 * 60 * 1000,
    });
  } else {
    pushProgressLine(lines, "Weekly", data.rate_limit?.secondary_window, 7 * 24 * 60 * 60 * 1000);
  }

  if (Array.isArray(data.additional_rate_limits)) {
    for (const entry of data.additional_rate_limits) {
      if (!entry?.rate_limit) continue;
      const name = typeof entry.limit_name === "string" ? entry.limit_name : "";
      let shortName = name.replace(/^GPT-[\d.]+-Codex-/, "");
      if (!shortName) shortName = name || "Model";
      pushProgressLine(lines, shortName, entry.rate_limit.primary_window, PERIOD_SESSION_MS);
      pushProgressLine(
        lines,
        `${shortName} Weekly`,
        entry.rate_limit.secondary_window,
        PERIOD_WEEKLY_MS
      );
    }
  }

  pushProgressLine(lines, "Reviews", data.code_review_rate_limit?.primary_window, 7 * 24 * 60 * 60 * 1000);

  const creditsFromBody = Number(data.credits?.balance);
  const creditsRemaining =
    headerCredits ?? (Number.isFinite(creditsFromBody) ? creditsFromBody : null);

  if (creditsRemaining !== null) {
    const limit = 1000;
    lines.push({
      type: "progress",
      label: "Credits",
      used: Math.max(0, Math.min(limit, limit - creditsRemaining)),
      limit,
      format: { kind: "count", suffix: "credits" },
      resetsAt: null,
      periodDurationMs: null,
    });
  }

  for (const line of lines) {
    if (line.type !== "progress") continue;
    Object.assign(line, buildProgressDetails(line));
  }

  if (tokenUsage?.daily?.length) {
    const now = new Date();
    const todayKey = dayKeyFromDate(now);
    const yesterday = new Date(now.getTime());
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = dayKeyFromDate(yesterday);

    let todayEntry: CcusageDailyEntry | null = null;
    let yesterdayEntry: CcusageDailyEntry | null = null;
    let totalTokens = 0;
    let totalCost = 0;
    let hasCost = false;

    for (const day of tokenUsage.daily) {
      const usageDayKey = dayKeyFromUsageDate(day.date);
      if (usageDayKey === todayKey) todayEntry = day;
      if (usageDayKey === yesterdayKey) yesterdayEntry = day;

      const dayTokens = Number(day.totalTokens);
      if (Number.isFinite(dayTokens)) totalTokens += dayTokens;

      const dayCost = usageCostUsd(day);
      if (dayCost != null) {
        totalCost += dayCost;
        hasCost = true;
      }
    }

    pushDayUsageLine(lines, "Today", todayEntry);
    pushDayUsageLine(lines, "Yesterday", yesterdayEntry);
    lines.push({
      type: "text",
      label: "Last 30 Days",
      value: costAndTokensLabel({ tokens: totalTokens, costUSD: hasCost ? totalCost : 0 }),
    });
  }

  return lines;
}

export async function getCodexUsage(): Promise<CodexUsageSnapshot> {
  try {
    const loaded = await loadAuth();
    if (!loaded?.auth) {
      return {
        providerId: "codex",
        displayName: "Codex",
        plan: null,
        fetchedAt: null,
        lines: [],
        error: "Not logged in. Run `codex` to authenticate.",
      };
    }

    if (loaded.auth.OPENAI_API_KEY && !loaded.auth.tokens?.access_token) {
      return {
        providerId: "codex",
        displayName: "Codex",
        plan: null,
        fetchedAt: null,
        lines: [],
        error: "Usage is unavailable when using API-key auth only.",
      };
    }

    let accessToken = loaded.auth.tokens?.access_token || null;
    if (!accessToken) {
      return {
        providerId: "codex",
        displayName: "Codex",
        plan: null,
        fetchedAt: null,
        lines: [],
        error: "Codex OAuth token is missing. Run `codex` to authenticate.",
      };
    }

    if (needsRefresh(loaded.auth, Date.now())) {
      const refreshed = await refreshToken(loaded);
      if (refreshed) accessToken = refreshed;
    }

    let usage;
    try {
      usage = await fetchUsageSnapshot(accessToken, loaded.auth.tokens?.account_id);
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status === 401 || status === 403) {
        const refreshed = await refreshToken(loaded);
        if (!refreshed) throw error;
        usage = await fetchUsageSnapshot(refreshed, loaded.auth.tokens?.account_id);
      } else {
        throw error;
      }
    }

    const tokenUsage = await queryTokenUsage();

    return {
      providerId: "codex",
      displayName: "Codex",
      plan: titleCasePlan(usage.data.plan_type),
      fetchedAt: new Date().toISOString(),
      lines: buildUsageLines(usage.response, usage.data, tokenUsage),
      error: null,
    };
  } catch (error) {
    return {
      providerId: "codex",
      displayName: "Codex",
      plan: null,
      fetchedAt: null,
      lines: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
