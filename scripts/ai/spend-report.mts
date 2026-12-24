import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  LOCAL_AI_BUDGET,
  MISSING_LOCAL_KEY,
  type SpendRow,
  dailyWarning,
  describeLocalSpend,
  formatUsd,
  localGatewayKey,
  readSpendReport,
  sumDays,
} from "../../packages/ai/src/local-spend/local-budget.ts";

const ROOT = join(import.meta.dirname, "../..");
const ENV_FILES = ["apps/api/.env", "apps/evals/.env", "apps/main/.env"];
const TOP = 8;
const RECENT_DAYS = 7;
const USD_WIDTH = 9;
const CALLS_WIDTH = 7;

/** Every app's `.env` holds the same local AI key, so the first that has it will do. */
function loadKey(): string | undefined {
  for (const file of ENV_FILES.map((name) => join(ROOT, name))) {
    if (localGatewayKey()) {
      break;
    }

    if (existsSync(file)) {
      process.loadEnvFile(file);
    }
  }

  return localGatewayKey();
}

function table(title: string, rows: SpendRow[], limit = TOP): string[] {
  const spent = rows.filter((row) => row.usd > 0).toSorted((a, b) => b.usd - a.usd);

  if (spent.length === 0) {
    return [];
  }

  return [
    "",
    title,
    ...spent
      .slice(0, limit)
      .map(
        ({ label, requests, usd }) =>
          `  ${formatUsd(usd).padStart(USD_WIDTH)}  ${String(requests).padStart(CALLS_WIDTH)} calls  ${label || "(untagged)"}`,
      ),
  ];
}

async function main(): Promise<void> {
  const key = loadKey();

  if (!key) {
    process.stderr.write(`${MISSING_LOCAL_KEY}\n`);
    process.exitCode = 1;
    return;
  }

  const [days, branches, models] = await Promise.all([
    readSpendReport({ group: "day", key }),
    readSpendReport({ group: "tag", key }),
    readSpendReport({ group: "model", key }),
  ]);

  const recent = days.toSorted((a, b) => b.label.localeCompare(a.label)).slice(0, RECENT_DAYS);

  const spend = sumDays(days);

  process.stdout.write(
    `${[
      describeLocalSpend(spend),
      ...[dailyWarning(spend)].filter((line) => line !== null),
      `Every machine and cloud agent that uses the local AI key, at list price. The budget (${formatUsd(LOCAL_AI_BUDGET.monthlyUsd)} a month, with a warning past ${formatUsd(LOCAL_AI_BUDGET.dailyUsd)} in a day) is the key's budget in Vercel and LOCAL_AI_BUDGET in packages/ai/src/local-spend/local-budget.ts; only the owner changes them.`,
      ...table("Recent days (UTC)", recent),
      ...table("This month by branch", branches),
      ...table("This month by model", models),
    ].join("\n")}\n`,
  );
}

await main();
