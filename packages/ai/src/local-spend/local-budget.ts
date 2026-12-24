// No package imports: `pnpm ai:spend` and `exam:reread` load this file by path in plain Node.

/**
 * What every contributor's machine and cloud agent may spend on models together. AI Gateway
 * enforces the monthly amount as the local AI key's budget, our own provider keys included,
 * and only the owner changes that in Vercel; commands read it to stop a run that wouldn't fit and
 * to say what's left. The daily amount only warns: spending today or tomorrow costs the same.
 */
export const LOCAL_AI_BUDGET = { dailyUsd: 10, monthlyUsd: 100 } as const;

/** A run this small just runs, whatever was spent. The key's own budget in Vercel still stops it. */
const SMALL_RUN_USD = 1;

export const MISSING_LOCAL_KEY =
  "A model call from a contributor's machine uses the team's local AI Gateway key, whose budget covers every machine: set AI_GATEWAY_API_KEY in this app's .env (.agents/guides/local-app.md). The Vercel login isn't used for AI here, since its spend has no budget.";

const REPORT_URL = "https://ai-gateway.vercel.sh/v1/report";

export function localGatewayKey(): string | undefined {
  return process.env.AI_GATEWAY_API_KEY?.trim() || undefined;
}

export type SpendRow = { label: string; requests: number; usd: number };

type ReportGroup = "day" | "model" | "tag";

/** The report's days are UTC, so a day and a month here are UTC too. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utcMonthStart(now: Date): string {
  return utcDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
}

/** A report that changed shape stops the run: reading it as $0 would let anything through. */
function reportChanged(detail: string): Error {
  return new Error(`AI Gateway's spend report changed shape (${detail}), so nothing was spent.`);
}

function readRow(row: unknown, group: ReportGroup): SpendRow {
  const record = typeof row === "object" && row !== null ? row : {};
  const read = (key: string): unknown => Reflect.get(record, key);
  const usd = read("market_cost");

  if (typeof usd !== "number" || !Number.isFinite(usd) || usd < 0) {
    throw reportChanged("a row without market_cost");
  }

  const label = read(group);

  return {
    label: typeof label === "string" ? label : "",
    requests: Number(read("request_count") ?? 0),
    usd,
  };
}

/**
 * The local AI key's own spend at list price (`market_cost`), calls our provider keys paid for
 * included, from every machine that uses it. Each query costs a fraction of a cent, so commands
 * read it once before they spend, never on every call.
 */
export async function readSpendReport({
  group,
  key,
  now = new Date(),
}: {
  group: ReportGroup;
  key: string;
  now?: Date;
}): Promise<SpendRow[]> {
  const query = new URLSearchParams({
    api_key_id: "self",
    end_date: utcDay(now),
    group_by: group,
    start_date: utcMonthStart(now),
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

export type LocalSpend = { monthUsd: number; todayUsd: number };

/** A month's total and today's, from the report's rows by day. */
export function sumDays(days: SpendRow[], now = new Date()): LocalSpend {
  const today = utcDay(now);

  return {
    monthUsd: days.reduce((sum, day) => sum + day.usd, 0),
    todayUsd: days.find((day) => day.label.startsWith(today))?.usd ?? 0,
  };
}

const CENT = 0.01;

export function formatUsd(usd: number): string {
  return usd > 0 && usd < CENT ? "under $0.01" : `$${usd.toFixed(2)}`;
}

function leftThisMonth({ monthUsd }: LocalSpend): number {
  return Math.max(0, LOCAL_AI_BUDGET.monthlyUsd - monthUsd);
}

/** The line an agent shows the owner when it asks to spend, so the month is always in view. */
export function describeLocalSpend(spend: LocalSpend): string {
  const { monthlyUsd } = LOCAL_AI_BUDGET;

  return `Local AI (every machine): ${formatUsd(spend.monthUsd)} of ${formatUsd(monthlyUsd)} this month, ${formatUsd(leftThisMonth(spend))} left, ${formatUsd(spend.todayUsd)} today (UTC).`;
}

/** Said, never enforced, once `needUsd` more takes the day past its amount while the month has room. */
export function dailyWarning(spend: LocalSpend, needUsd = 0): string | null {
  const { dailyUsd } = LOCAL_AI_BUDGET;

  return leftThisMonth(spend) > 0 && spend.todayUsd + needUsd > dailyUsd
    ? `Warning: past ${formatUsd(dailyUsd)} in a day. Nothing stops, so don't wait for tomorrow: check that the task needs it and that nothing cheaper answers the same question.`
    : null;
}

/**
 * Why `needUsd` more doesn't fit, or `null` when it does. With nothing left, even a run whose cost
 * is unknown or rounds to zero stops.
 */
function localBudgetMessage(spend: LocalSpend, needUsd: number): string | null {
  const left = leftThisMonth(spend);

  if (left > 0 && needUsd <= left) {
    return null;
  }

  return `Stopped before spending: this needs about ${formatUsd(needUsd)}. ${describeLocalSpend(spend)} Show the owner \`pnpm ai:spend\` with what you want to run and this forecast, and ask; \`--confirm\` passes a command's own limit, never this budget.`;
}

/**
 * Reads what every machine spent and says whether `needUsd` more fits, printing the line either
 * way. Work known to cost nothing, or no more than `SMALL_RUN_USD`, skips the paid report.
 */
export async function checkLocalBudget({
  needUsd,
  unknown = false,
}: {
  needUsd: number;
  unknown?: boolean;
}): Promise<string | null> {
  if (needUsd === 0 && !unknown) {
    return null;
  }

  const key = localGatewayKey();

  if (!key) {
    return MISSING_LOCAL_KEY;
  }

  if (!unknown && needUsd <= SMALL_RUN_USD) {
    return null;
  }

  const spend = sumDays(await readSpendReport({ group: "day", key }));
  const overBudget = localBudgetMessage(spend, needUsd);
  const warning = overBudget ? null : dailyWarning(spend, needUsd);
  process.stdout.write(`${[describeLocalSpend(spend), warning].filter(Boolean).join("\n")}\n`);
  return overBudget;
}
