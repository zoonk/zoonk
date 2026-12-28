import {
  appendFileSync,
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

// No package imports: `pnpm ai:spend` and `exam:reread` load this file by path in plain Node.

/**
 * What our own work may spend on models without the owner's word: a branch is one task, and a month
 * covers every machine. Only the owner changes them. AI Gateway's own budgets count the calls our
 * provider keys pay for but don't refuse them (28 Dec 2026), so each local call is checked here.
 */
const LOCAL_AI_BUDGET = { branchUsd: 3, monthlyUsd: 100 } as const;

export const MISSING_LOCAL_KEY =
  "A model call from a contributor's machine uses the team's local AI Gateway key: set AI_GATEWAY_API_KEY in this app's .env (.agents/guides/local-app.md). The Vercel login isn't used for AI here.";

const REPORT_URL = "https://ai-gateway.vercel.sh/v1/report";
const DAY_MS = 24 * 60 * 60 * 1000;

export type SpendCall = {
  at: string;
  branch: string;
  /** It went straight to its provider, so the gateway's report never has it. */
  direct?: boolean;
  job: string;
  kind: "call";
  model: string;
  usd: number;
};

/** The owner's yes: the branch may spend up to `upToUsd`, whatever the month has left. */
type SpendGrant = { at: string; branch: string; kind: "grant"; upToUsd: number; why: string };

/** What the month's report holds beyond this machine's calls. */
type SpendElsewhere = { at: string; kind: "elsewhere"; usd: number };

type SpendEntry = SpendCall | SpendElsewhere | SpendGrant;

type SpendTotals = {
  branches: Map<string, { spentUsd: number; upToUsd: number }>;
  bytesRead: number;
  directUsd: number;
  elsewhere: { at: number; usd: number } | null;
  spentUsd: number;
};

export function localGatewayKey(): string | undefined {
  return process.env.AI_GATEWAY_API_KEY?.trim() || undefined;
}

/** The checkout's branch, read from `.git` without starting git on every call. */
function readBranch(directory: string): string | null {
  const git = join(directory, ".git");
  const info = statSync(git, { throwIfNoEntry: false });

  if (!info) {
    const parent = dirname(directory);
    return parent === directory ? null : readBranch(parent);
  }

  const gitDirectory = info.isFile()
    ? readFileSync(git, "utf8")
        .replace(/^gitdir:\s*/u, "")
        .trim()
    : git;

  return readFileSync(join(gitDirectory, "HEAD"), "utf8")
    .trim()
    .replace(/^ref: refs\/heads\//u, "");
}

/** AI Gateway takes reporting tags of 1 to 64 characters. */
const MAX_TAG = 64;

export function localBranch(directory = process.cwd()): string {
  return (readBranch(directory) || basename(directory)).slice(0, MAX_TAG);
}

const CENT = 0.01;

export function formatUsd(usd: number): string {
  return usd > 0 && usd < CENT ? "under $0.01" : `$${usd.toFixed(2)}`;
}

/** Days and months are UTC, as the gateway's report counts them. */
function toDates(now: Date) {
  const [year, month] = now.toISOString().split("-");
  return { month: `${year}-${month}`, today: now.toISOString().slice(0, "2026-12-28".length) };
}

function ledgerFile(now: Date): string {
  return join(homedir(), ".local/share/zoonk/ai-spend", `${toDates(now).month}.jsonl`);
}

function isEntry(value: unknown): value is SpendEntry {
  return typeof value === "object" && value !== null && "kind" in value;
}

function parseEntry(line: string): SpendEntry[] {
  try {
    const entry: unknown = JSON.parse(line);
    return isEntry(entry) ? [entry] : [];
    // oxlint-disable-next-line zoonk/no-silent-catch -- A full disk or a crash cuts one line short, which mustn't stop every later call.
  } catch {
    return [];
  }
}

function parseEntries(text: string): SpendEntry[] {
  return text.split("\n").flatMap((line) => parseEntry(line));
}

export function readSpendCalls(now = new Date()): SpendCall[] {
  const file = ledgerFile(now);
  const exists = statSync(file, { throwIfNoEntry: false });
  const entries = exists ? parseEntries(readFileSync(file, "utf8")) : [];

  return entries.filter((entry) => entry.kind === "call");
}

function record(entry: SpendEntry): void {
  const file = ledgerFile(new Date(entry.at));
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(entry)}\n`);
}

function branchTotals(totals: SpendTotals, branch: string) {
  return totals.branches.get(branch) ?? { spentUsd: 0, upToUsd: 0 };
}

function count(totals: SpendTotals, entry: SpendEntry): void {
  if (entry.kind === "elsewhere") {
    totals.elsewhere = { at: Date.parse(entry.at), usd: entry.usd };
    return;
  }

  const branch = branchTotals(totals, entry.branch);

  if (entry.kind === "grant") {
    totals.branches.set(entry.branch, { ...branch, upToUsd: entry.upToUsd });
    return;
  }

  totals.branches.set(entry.branch, { ...branch, spentUsd: branch.spentUsd + entry.usd });
  totals.spentUsd += entry.usd;
  totals.directUsd += entry.direct ? entry.usd : 0;
}

const totalsByFile = new Map<string, SpendTotals>();

/** Reads only what was added since this process last looked, since every call asks. */
function readTotals(now: Date): SpendTotals {
  const file = ledgerFile(now);

  const totals = totalsByFile.get(file) ?? {
    branches: new Map(),
    bytesRead: 0,
    directUsd: 0,
    elsewhere: null,
    spentUsd: 0,
  };

  totalsByFile.set(file, totals);
  const added = (statSync(file, { throwIfNoEntry: false })?.size ?? 0) - totals.bytesRead;

  if (added <= 0) {
    return totals;
  }

  const bytes = Buffer.alloc(added);
  const handle = openSync(file, "r");
  readSync(handle, bytes, 0, added, totals.bytesRead);
  closeSync(handle);
  const whole = bytes.subarray(0, bytes.lastIndexOf("\n") + 1);
  totals.bytesRead += whole.length;
  parseEntries(whole.toString("utf8")).forEach((entry) => count(totals, entry));

  return totals;
}

function monthUsd({ elsewhere, spentUsd }: SpendTotals): number {
  return spentUsd + (elsewhere?.usd ?? 0);
}

export function describeLocalSpend({
  branch,
  now = new Date(),
}: {
  branch: string;
  now?: Date;
}): string {
  const { branchUsd, monthlyUsd } = LOCAL_AI_BUDGET;
  const totals = readTotals(now);
  const { spentUsd, upToUsd } = branchTotals(totals, branch);

  return `Paid AI: this branch has used ${formatUsd(spentUsd)} of ${formatUsd(Math.max(branchUsd, upToUsd))}, and all local work ${formatUsd(monthUsd(totals))} of ${formatUsd(monthlyUsd)} this month.`;
}

/**
 * Why a call, or a run forecast at `needUsd`, can't be paid for, or `null` when it can. Calls
 * already in flight finish, so a branch can end a little past its amount.
 */
export function refuseLocalSpend({
  branch,
  needUsd = 0,
  now = new Date(),
}: {
  branch: string;
  needUsd?: number;
  now?: Date;
}): string | null {
  const { branchUsd, monthlyUsd } = LOCAL_AI_BUDGET;
  const totals = readTotals(now);
  const { spentUsd, upToUsd } = branchTotals(totals, branch);
  const ownRoom = Math.min(branchUsd - spentUsd, monthlyUsd - monthUsd(totals));
  const room = Math.max(ownRoom, upToUsd - spentUsd);

  if (room > 0 && needUsd <= room) {
    return null;
  }

  return [
    `Stopped before paying${needUsd > 0 ? ` about ${formatUsd(needUsd)}` : ""}. ${describeLocalSpend({ branch, now })}`,
    "Settle it for free first: `eval:run --saved`, an eval of Claude or GPT-6.3 Astra (a subscription answers it), a seeded persona.",
    'When only a paid run can, ask the owner for an amount and say what it settles; after their yes, `pnpm ai:spend allow <usd> --why "<their words>"`.',
    "Never wait for a new month or move to another branch: finish the rest and open the handoff with the check that's still open and its forecast.",
  ].join("\n");
}

export function recordLocalCall(call: Omit<SpendCall, "at" | "kind">): void {
  record({ ...call, at: new Date().toISOString(), kind: "call" });
}

export function allowBranchSpend({
  branch,
  usd,
  why,
}: {
  branch: string;
  usd: number;
  why: string;
}): void {
  const now = new Date();
  const { spentUsd } = branchTotals(readTotals(now), branch);
  record({ at: now.toISOString(), branch, kind: "grant", upToUsd: spentUsd + usd, why });
}

export type SpendRow = { label: string; requests: number; usd: number };

function reportChanged(detail: string): Error {
  return new Error(`AI Gateway's spend report changed shape (${detail}).`);
}

function readRow(row: unknown, group: string): SpendRow {
  const cells = typeof row === "object" && row !== null ? row : {};
  const read = (key: string): unknown => Reflect.get(cells, key);
  const label = read(group);
  const usd = read("market_cost");

  if (typeof usd !== "number" || !Number.isFinite(usd) || usd < 0) {
    throw reportChanged("a row without market_cost");
  }

  return {
    label: typeof label === "string" ? label : "",
    requests: Number(read("request_count") ?? 0),
    usd,
  };
}

/**
 * What AI Gateway charged or passed to our provider keys this month, at list price (`market_cost`),
 * for the whole team or this key alone. Each query costs half a cent.
 */
export async function readSpendReport({
  group,
  key,
  now = new Date(),
  ownKey = false,
}: {
  group: "api_key_name" | "day";
  key: string;
  now?: Date;
  ownKey?: boolean;
}): Promise<SpendRow[]> {
  const { month, today } = toDates(now);

  const query = new URLSearchParams({
    end_date: today,
    group_by: group,
    start_date: `${month}-01`,
    ...(ownKey && { api_key_id: "self" }),
  });

  const response = await fetch(`${REPORT_URL}?${query}`, {
    headers: { authorization: `Bearer ${key}` },
  });

  if (!response.ok) {
    throw new Error(
      `AI Gateway's spend report answered ${response.status}: ${await response.text()}`,
    );
  }

  const body: unknown = await response.json();
  const results: unknown = typeof body === "object" && body ? Reflect.get(body, "results") : null;

  if (!Array.isArray(results)) {
    throw reportChanged("no results list");
  }

  return results.map((row) => readRow(row, group));
}

/** Once a day, counts what other machines, and branches without this check, spent on the same key. */
export async function countSpendElsewhere({
  key,
  now = new Date(),
}: {
  key: string;
  now?: Date;
}): Promise<void> {
  const { elsewhere } = readTotals(now);

  if (elsewhere && now.getTime() - elsewhere.at < DAY_MS) {
    return;
  }

  const days = await readSpendReport({ group: "day", key, now, ownKey: true });
  const total = days.reduce((sum, day) => sum + day.usd, 0);
  const { directUsd, spentUsd } = readTotals(now);
  const usd = Math.max(0, total - (spentUsd - directUsd));
  record({ at: now.toISOString(), kind: "elsewhere", usd });
}
