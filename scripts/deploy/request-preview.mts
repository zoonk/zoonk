import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";
import { listChangedApps, parsePreviewApps } from "./preview-apps.mts";
import { getCountStart, refusePreview } from "./preview-limit.mts";

const USAGE = `Usage: pnpm preview [pr] [--apps main,sites] [--owner-said "<their words>"]

Puts a PR on Vercel for a person to try, the current branch's without a number. It builds the apps
the PR changes, with the API and Main; --apps names others. Past the limit it needs the owner's yes.
`;

const WORKFLOW = "pr-preview.yml";

function gh(args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" });
}

function readPullRequest(pr: string | undefined) {
  return z
    .object({ headRefName: z.string(), number: z.number() })
    .parse(JSON.parse(gh(["pr", "view", ...(pr ? [pr] : []), "--json", "number,headRefName"])));
}

function readFiles(pr: number): string[] {
  const path = `repos/{owner}/{repo}/pulls/${pr}/files?per_page=100`;
  return gh(["api", "--paginate", path, "--jq", ".[].filename"]).split("\n").filter(Boolean);
}

function readRuns() {
  const since = getCountStart(new Date());

  const query = `run list --workflow ${WORKFLOW} --event workflow_dispatch --created >=${since} --limit 200 --json conclusion,displayTitle`;

  return z
    .array(z.object({ conclusion: z.string().nullable(), displayTitle: z.string() }))
    .parse(JSON.parse(gh(query.split(" "))));
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    apps: { type: "string" },
    help: { type: "boolean" },
    "owner-said": { type: "string" },
  },
});

function request(): void {
  const { headRefName, number: pr } = readPullRequest(positionals[0]);
  const apps = values.apps ? parsePreviewApps(values.apps) : listChangedApps(readFiles(pr));

  if (apps.length === 0) {
    throw new Error(
      `#${pr} changes no app a preview shows. Name one with --apps to build it anyway.`,
    );
  }

  const refusal = values["owner-said"]?.trim()
    ? null
    : refusePreview({ apps, pr, runs: readRuns() });

  if (refusal) {
    throw new Error(refusal);
  }

  process.stdout.write(`Building ${apps.join(", ")} for #${pr}\n`);

  const inputs = ["-f", `pr=${pr}`, "-f", `apps=${apps.join(", ")}`];

  execFileSync("gh", ["workflow", "run", WORKFLOW, "--ref", headRefName, ...inputs], {
    stdio: "inherit",
  });
}

if (values.help) {
  process.stdout.write(USAGE);
} else {
  try {
    request();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
