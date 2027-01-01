import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";
import { listChangedApps, parsePreviewApps } from "./preview-apps.mts";
import { refusePreview } from "./preview-limit.mts";
import { PREVIEW_WORKFLOW, gh, listPreviews } from "./preview-runs.mts";

const USAGE = `Usage: pnpm preview [pr] [--apps main,sites] [--owner-said "<their words>"]

Puts a PR on Vercel for a person to try, the current branch's without a number. It builds the apps
the PR changes, with the API and Main, and a link to any other opens production; --apps names the
ones to build. Past the limit it needs the owner's yes.
`;

function readPullRequest(pr: string | undefined) {
  return z
    .object({ headRefName: z.string(), number: z.number() })
    .parse(JSON.parse(gh(["pr", "view", ...(pr ? [pr] : []), "--json", "number,headRefName"])));
}

function readFiles(pr: number): string[] {
  const path = `repos/{owner}/{repo}/pulls/${pr}/files?per_page=100`;
  return gh(["api", "--paginate", path, "--jq", ".[].filename"]).split("\n").filter(Boolean);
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

  const asked = {
    agreed: Boolean(values["owner-said"]?.trim()),
    apps: apps.join(", "),
    createdAt: Date.now(),
    number: Number.POSITIVE_INFINITY,
    pr,
  };

  // The workflow refuses it too. Asking here first leaves the PR's running preview alone.
  const refusal = refusePreview(asked, listPreviews());

  if (refusal) {
    throw new Error(refusal);
  }

  process.stdout.write(`Building ${asked.apps} for #${pr}. Links to other apps open production.\n`);

  const inputs = [`pr=${pr}`, `apps=${asked.apps}`, `owner_agreed=${asked.agreed}`];

  execFileSync(
    "gh",
    [
      "workflow",
      "run",
      PREVIEW_WORKFLOW,
      "--ref",
      headRefName,
      ...inputs.flatMap((input) => ["-f", input]),
    ],
    { stdio: "inherit" },
  );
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
