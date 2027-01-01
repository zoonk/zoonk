import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  MISSING_LOCAL_KEY,
  type SpendRow,
  allowBranchSpend,
  countSpendElsewhere,
  describeLocalSpend,
  formatUsd,
  localBranch,
  localGatewayKey,
  readSpendCalls,
  readSpendReport,
} from "../../packages/ai/src/local-spend/local-budget.ts";
import { SPENT_ON } from "../../packages/ai/src/provenance/ai-generation-event.ts";

const USAGE = `Usage: pnpm ai:spend
       pnpm ai:spend allow <usd> --why "<the owner's words>"

Shows what this month's model calls cost: this machine's by branch, command and model, then the
whole team's, production included. \`allow\` records the owner's yes for this branch to spend that
much more.
`;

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

function table(title: string, rows: SpendRow[]): string[] {
  const spent = rows.filter((row) => row.usd > 0);

  return spent.length === 0
    ? []
    : [
        "",
        title,
        ...spent.map(
          ({ label, requests, usd }) =>
            `  ${formatUsd(usd).padStart(USD_WIDTH)}  ${String(requests).padStart(CALLS_WIDTH)} calls  ${label}`,
        ),
      ];
}

function costliest(rows: SpendRow[]): SpendRow[] {
  return rows.toSorted((a, b) => b.usd - a.usd).slice(0, TOP);
}

function localRows(group: "branch" | "job" | "model"): SpendRow[] {
  const calls = Map.groupBy(readSpendCalls(), (call) => call[group]);

  return costliest(
    [...calls].map(([label, made]) => ({
      label,
      requests: made.length,
      usd: made.reduce((sum, call) => sum + call.usd, 0),
    })),
  );
}

async function report(key: string): Promise<string[]> {
  await countSpendElsewhere({ key });

  const [keys, days, tags] = await Promise.all([
    readSpendReport({ group: "api_key_name", key }),
    readSpendReport({ group: "day", key }),
    readSpendReport({ group: "tag", key }),
  ]);

  return [
    describeLocalSpend({ branch: localBranch(ROOT) }),
    ...table("This machine, by branch", localRows("branch")),
    ...table("This machine, by command", localRows("job")),
    ...table("This machine, by model", localRows("model")),
    ...table(
      "The whole team, by key (a few minutes behind)",
      costliest(keys).map((row) => ({
        ...row,
        label: row.label || "no key: production and previews",
      })),
    ),
    ...table(
      "Of that, what Zoonk pays for",
      tags.filter(({ label }) => SPENT_ON.some((tag) => tag === label)),
    ),
    ...table(
      "The whole team, by day (UTC)",
      days.toSorted((a, b) => b.label.localeCompare(a.label)).slice(0, RECENT_DAYS),
    ),
  ];
}

function allow({ usd, why }: { usd: number; why: string }): string[] {
  const branch = localBranch(ROOT);
  allowBranchSpend({ branch, usd, why });
  return [describeLocalSpend({ branch })];
}

async function run(): Promise<string[] | null> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { why: { type: "string" } },
  });

  const [command, amount] = positionals;
  const usd = Number(amount);

  if (command === "allow") {
    return usd > 0 && values.why ? allow({ usd, why: values.why }) : null;
  }

  if (command) {
    return null;
  }

  const key = loadKey();
  return key ? report(key) : [MISSING_LOCAL_KEY];
}

const lines = await run();

if (lines) {
  process.stdout.write(`${lines.join("\n")}\n`);
} else {
  process.stderr.write(USAGE);
  process.exitCode = 1;
}
