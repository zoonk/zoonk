/* oxlint-disable no-console -- Says which side is serving and capturing, since a build takes minutes. */
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream, existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { MS_PER_MINUTE, MS_PER_SECOND } from "../../packages/utils/src/date.ts";
import { getServiceUrl } from "../dev/config.mts";
import { isAppAnswer } from "../dev/ready.mts";
import { inlineRscPayload } from "../verify/requests.mts";
import { analyzeDevelopmentDatabase } from "../worktree/databases.mts";
import { type CaptureOptions, captureFrom } from "./capture-side.mts";
import { compareSides } from "./compare.mts";
import { readShots } from "./media.mts";
import { type BaseCheckout, prepareBase } from "./prove-base.mts";
import { OUT, PROOF, ProveError, REPOSITORY, runLogged } from "./prove-shell.mts";
import { PAGES_COMPARISON, type PagesComparison } from "./section.mts";

const BUILD_WAIT_MS = 30 * MS_PER_MINUTE;
const POLL_MS = 3 * MS_PER_SECOND;
const REQUEST_MS = 10 * MS_PER_SECOND;
const STOP_WAIT_MS = 60 * MS_PER_SECOND;

function buildField(row: string): unknown {
  try {
    const root: unknown = JSON.parse(row.slice("0:".length));
    return typeof root === "object" && root !== null ? Reflect.get(root, "b") : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Next.js writes the build id into the root row (`0:`) of the payload each page inlines, as `"b"`,
 * when no deployment id is set, as on a local `next start`.
 */
function servedBuildId(html: string): string | undefined {
  const ids = new Set(
    inlineRscPayload(html)
      .split("\n")
      .filter((row) => row.startsWith("0:"))
      .map((row) => buildField(row)),
  );

  const [id] = ids;
  return ids.size === 1 && typeof id === "string" ? id : undefined;
}

/** The server answers with the build `pnpm start` just wrote, not an earlier one. */
async function servesCurrentBuild({
  app,
  checkout,
  url,
}: {
  app: string;
  checkout: string;
  url: string;
}) {
  const built = await readFile(join(checkout, "apps", app, ".next", "BUILD_ID"), "utf8").catch(
    () => "",
  );

  const html = await fetch(url, { signal: AbortSignal.timeout(REQUEST_MS) })
    .then(async (response) => response.text())
    .catch(() => "");

  return built.trim() !== "" && servedBuildId(html) === built.trim();
}

async function stop(child: ChildProcess | undefined): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  const exited = once(child, "exit");
  child.kill("SIGTERM");
  // Unref'd, so a stack that stops at once doesn't hold the command open for the rest of the wait.
  await Promise.race([exited, sleep(STOP_WAIT_MS, undefined, { ref: false })]);

  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
  }
}

/**
 * A stack this command didn't start may let a capture's taps pay for AI, and stopping it isn't
 * this command's call, so a checkout that already serves its app is refused. The launcher's
 * services stop with it (`stop-with-launcher.mts`), so stopping the launcher stops the stack.
 */
async function serve({
  app,
  checkout,
  environment,
  log,
}: {
  app: string;
  checkout: string;
  environment: NodeJS.ProcessEnv;
  log: string;
}): Promise<ChildProcess> {
  const url = getServiceUrl({ currentDirectory: checkout, serviceName: app });

  const answers = await fetch(url, { signal: AbortSignal.timeout(REQUEST_MS) }).then(
    async (response) => isAppAnswer({ body: await response.text(), status: response.status }),
    () => false,
  );

  if (answers) {
    throw new ProveError(
      2,
      `${url} is already served from ${checkout}. Stop that stack (pnpm dev:stop there) so this command can serve it with paid AI blocked, then run again.`,
    );
  }

  const stream = createWriteStream(log, { flags: "a" });
  await once(stream, "open");

  const child = spawn(
    process.execPath,
    ["scripts/dev/start.mts", "--production", ...new Set([app, "api"])],
    {
      cwd: checkout,
      env: { ...environment, ZOONK_NO_AI_SPEND: "1" },
      stdio: ["ignore", stream, stream],
    },
  );

  const deadline = Date.now() + BUILD_WAIT_MS;
  const output = `Its output: ${relative(REPOSITORY, log)}`;

  try {
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new ProveError(2, `pnpm start stopped in ${checkout}. ${output}`);
      }

      // oxlint-disable-next-line no-await-in-loop -- polls until the build serves
      if (await servesCurrentBuild({ app, checkout, url })) {
        return child;
      }

      // oxlint-disable-next-line no-await-in-loop -- polls until the build serves
      await sleep(POLL_MS);
    }

    throw new ProveError(2, `${url} didn't serve ${checkout}'s build within 30 minutes. ${output}`);
  } catch (error) {
    await stop(child);
    throw error;
  }
}

/** `dev:persona` names its source learner too (`--from`), and the learner it made last. */
async function personaEmail({ args, checkout }: { args: string; checkout: string }) {
  const log = join(PROOF, `persona-${Date.now()}.log`);

  const code = await runLogged({
    args: ["dev:persona", ...args.split(/\s+/u).filter(Boolean)],
    checkout,
    environment: process.env,
    log,
  });

  const output = await readFile(log, "utf8");
  const printed = output.split("\n").slice(2).join("\n");
  const email = [...printed.matchAll(/[\w.+-]+@zoonk\.test/gu)].at(-1)?.[0];

  if (code !== 0 || !email) {
    throw new ProveError(
      2,
      `pnpm dev:persona ${args} failed in ${checkout}. Its output: ${relative(REPOSITORY, log)}`,
    );
  }

  return email;
}

export type Pictures = { options: CaptureOptions; persona?: string };
export type Measure = { app: string; email?: string; flags: string[]; paths: string[] };

const SIDES = [
  { label: "the base", name: "base", side: "before" },
  { label: "this branch", name: "head", side: "after" },
] as const;

const COMPARED = "## Compared with the baseline";

async function measureSide({
  checkout,
  environment,
  measure,
  name,
}: {
  checkout: string;
  environment: NodeJS.ProcessEnv;
  measure: Measure;
  name: "base" | "head";
}): Promise<void> {
  const folder = join(OUT, "pages", name);
  const log = join(PROOF, `${name}-pages.log`);
  await rm(folder, { force: true, recursive: true });

  await runLogged({
    args: [
      "verify:pages",
      "--app",
      measure.app,
      ...(name === "base" ? ["--checkout", checkout] : ["--baseline", join(OUT, "pages", "base")]),
      ...(measure.email ? ["--email", measure.email] : []),
      ...measure.flags,
      "--out",
      folder,
      ...measure.paths,
    ],
    checkout: REPOSITORY,
    environment,
    log,
  });

  // verify:pages exits 1 on a failing check too; only a missing report means it didn't measure.
  if (!existsSync(join(folder, "report.md"))) {
    throw new ProveError(
      2,
      `verify:pages didn't measure ${name === "base" ? "the base" : "this branch"}. Its output: ${relative(REPOSITORY, log)}`,
    );
  }

  console.log(
    `Measured ${name === "base" ? "the base" : "this branch"} into ${relative(REPOSITORY, folder)}`,
  );
}

/** The head report's comparison with the base's run, for the Proof section. */
async function saveComparison({ baseLabel, head }: { baseLabel: string; head: string }) {
  const report = await readFile(join(OUT, "pages", "head", "report.md"), "utf8");
  const start = report.indexOf(COMPARED);
  const next = report.indexOf("\n## ", start + COMPARED.length);

  if (start === -1) {
    throw new ProveError(2, "This branch's verify:pages report has no comparison with the base.");
  }

  const comparison: PagesComparison = {
    head,
    markdown: report
      .slice(start, next === -1 ? undefined : next)
      .replace(COMPARED, `### Compared with ${baseLabel}`)
      .trim(),
  };

  await writeFile(join(OUT, PAGES_COMPARISON), `${JSON.stringify(comparison, null, 2)}\n`);
}

async function noSetUp(): Promise<void> {
  // The run already set the base up before its first side.
}

/** This branch's capture code and steps run against each side's server, one side's stack at a time. */
export async function captureEachSide({
  base,
  baseCommit,
  baseLabel,
  environment,
  headCommit,
  measure,
  pictures,
}: {
  base: BaseCheckout;
  baseCommit: string;
  baseLabel: string;
  environment: NodeJS.ProcessEnv;
  headCommit: string;
  measure?: Measure;
  pictures?: Pictures;
}): Promise<void> {
  const app = pictures?.options.app ?? measure?.app ?? "main";

  if (measure) {
    await rm(join(OUT, PAGES_COMPARISON), { force: true });
  }

  for (const { label, name, side } of SIDES) {
    const checkout = name === "base" ? base.path : REPOSITORY;
    let child: ChildProcess | undefined;

    try {
      if (measure) {
        // oxlint-disable-next-line no-await-in-loop -- one side at a time
        await analyzeDevelopmentDatabase(checkout);
      }

      console.log(`Serving ${app} from ${label}…`);
      // oxlint-disable-next-line no-await-in-loop -- one side's servers at a time
      child = await serve({ app, checkout, environment, log: join(PROOF, `${name}-server.log`) });

      if (pictures) {
        const email = pictures.persona
          ? // oxlint-disable-next-line no-await-in-loop -- one side at a time
            await personaEmail({ args: pictures.persona, checkout })
          : pictures.options.email;

        // oxlint-disable-next-line no-await-in-loop -- one side at a time
        const { files } = await captureFrom({
          checkout,
          options: { ...pictures.options, email },
          out: OUT,
          side,
        });

        console.log(
          `${files.length} pictures of ${label} in ${relative(REPOSITORY, join(OUT, side))}`,
        );
      }

      if (measure) {
        // oxlint-disable-next-line no-await-in-loop -- one side at a time
        await measureSide({ checkout, environment, measure, name });
      }
    } finally {
      // oxlint-disable-next-line no-await-in-loop -- one side's servers at a time
      await stop(child);
    }

    if (name === "base") {
      // oxlint-disable-next-line no-await-in-loop -- puts the base back before this branch's side
      await prepareBase({ base, commit: baseCommit, owner: REPOSITORY, setUp: noSetUp });
    }
  }

  if (measure) {
    await saveComparison({ baseLabel, head: headCommit });
  }
}

export async function picturesDiffer(): Promise<boolean> {
  const [before, after] = await Promise.all([
    readShots(join(OUT, "before")),
    readShots(join(OUT, "after")),
  ]);

  const changes = await compareSides(OUT, { after, before });
  return changes.some(({ change }) => Boolean(change.box));
}
