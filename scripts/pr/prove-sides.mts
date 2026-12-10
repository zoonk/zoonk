/* oxlint-disable no-console -- Says which side is serving and capturing, since a build takes minutes. */
import { type ChildProcess, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { MS_PER_MINUTE, MS_PER_SECOND } from "../../packages/utils/src/date.ts";
import { getServiceUrl } from "../dev/config.mts";
import { runForegroundCommand } from "../dev/process.mts";
import { type CaptureOptions, captureFrom } from "./capture-side.mts";
import { compareSides } from "./compare.mts";
import { readCapture } from "./media.mts";
import { type BaseCheckout, prepareBase } from "./prove-base.mts";
import { OUT, PROOF, ProveError, REPOSITORY, pnpm, runLogged } from "./prove-shell.mts";
import { readCheckoutBuild, servedBuildId } from "./provenance.mts";

const BUILD_WAIT_MS = 30 * MS_PER_MINUTE;
const POLL_MS = 3 * MS_PER_SECOND;
const REQUEST_MS = 10 * MS_PER_SECOND;

type Stack = { child?: ChildProcess; checkout: string };

async function servesCurrentBuild({ app, checkout, url }: { app: string; checkout: string; url: string }) {
  const build = await readCheckoutBuild({ app, repository: checkout });

  const html = await fetch(url, { signal: AbortSignal.timeout(REQUEST_MS) })
    .then(async (response) => response.text())
    .catch(() => "");

  return build.current !== undefined && servedBuildId(html) === build.current;
}

/**
 * Serves `checkout`'s current production build with paid AI blocked, starting `pnpm start` there
 * unless its URL already serves that build; only a stack this started is stopped after.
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
}): Promise<Stack> {
  const url = getServiceUrl({ currentDirectory: checkout, serviceName: app });

  if (await servesCurrentBuild({ app, checkout, url })) {
    return { checkout };
  }

  const stream = createWriteStream(log, { flags: "a" });
  await once(stream, "open");

  const child = spawn(pnpm.command, [...pnpm.args, "start", ...new Set([app, "api"])], {
    cwd: checkout,
    env: { ...environment, ZOONK_NO_AI_SPEND: "1" },
    stdio: ["ignore", stream, stream],
  });

  const deadline = Date.now() + BUILD_WAIT_MS;
  const output = `Its output: ${relative(REPOSITORY, log)}`;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new ProveError(2, `pnpm start stopped in ${checkout}. ${output}`);
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until the build serves
    if (await servesCurrentBuild({ app, checkout, url })) {
      return { checkout, child };
    }

    // oxlint-disable-next-line no-await-in-loop -- polls until the build serves
    await sleep(POLL_MS);
  }

  throw new ProveError(2, `${url} didn't serve ${checkout}'s build within 30 minutes. ${output}`);
}

async function stopStack(stack: Stack | undefined): Promise<void> {
  if (!stack?.child) {
    return;
  }

  await runForegroundCommand({
    args: [...pnpm.args, "dev:stop"],
    command: pnpm.command,
    currentDirectory: stack.checkout,
    environment: process.env,
    stdio: "ignore",
  });
}

async function personaEmail({ args, checkout }: { args: string; checkout: string }) {
  const log = join(PROOF, `persona-${Date.now()}.log`);

  const code = await runLogged({
    args: ["dev:persona", ...args.split(/\s+/u).filter(Boolean)],
    checkout,
    environment: process.env,
    log,
  });

  const output = await readFile(log, "utf8");
  const email = /[\w.+-]+@zoonk\.test/u.exec(output)?.[0];

  if (code !== 0 || !email) {
    throw new ProveError(2, `pnpm dev:persona ${args} failed in ${checkout}. Its output: ${relative(REPOSITORY, log)}`);
  }

  return email;
}

export type Pictures = { options: CaptureOptions; persona?: string };
export type Measure = { email?: string; paths: string[] };

const SIDES = [
  { label: "the base", name: "base", side: "before" },
  { label: "this branch", name: "head", side: "after" },
] as const;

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
}): Promise<string> {
  const folder = join(OUT, "pages", name);

  const code = await runLogged({
    args: [
      "verify:pages",
      ...(name === "base" ? ["--checkout", checkout] : ["--baseline", join(OUT, "pages", "base")]),
      ...(measure.email ? ["--email", measure.email] : []),
      "--out",
      folder,
      ...measure.paths,
    ],
    checkout: REPOSITORY,
    environment,
    log: join(PROOF, `${name}-pages.log`),
  });

  return `measured into ${relative(REPOSITORY, folder)}${code === 0 ? "" : " (some checks failed: read its report)"}`;
}

/**
 * Serves the base's build, then this branch's, one at a time, and captures and measures each the
 * same way: this branch's capture code and steps against each side's server.
 */
export async function captureEachSide({
  base,
  baseCommit,
  environment,
  measure,
  pictures,
}: {
  base: BaseCheckout;
  baseCommit: string;
  environment: NodeJS.ProcessEnv;
  measure?: Measure;
  pictures?: Pictures;
}): Promise<void> {
  const app = pictures?.options.app ?? "main";

  for (const { label, name, side } of SIDES) {
    const checkout = name === "base" ? base.path : REPOSITORY;
    let stack: Stack | undefined;

    try {
      console.log(`Serving ${app} from ${label}…`);
      // oxlint-disable-next-line no-await-in-loop -- one side's servers at a time
      stack = await serve({ app, checkout, environment, log: join(PROOF, `${name}-server.log`) });

      if (pictures) {
        const email = pictures.persona
          ? // oxlint-disable-next-line no-await-in-loop -- one side at a time
            await personaEmail({ args: pictures.persona, checkout })
          : pictures.options.email;

        // oxlint-disable-next-line no-await-in-loop -- one side at a time
        const { items } = await captureFrom({
          checkout,
          options: { ...pictures.options, email },
          out: OUT,
          side,
        });

        console.log(`${items.length} pictures of ${label} in ${relative(REPOSITORY, join(OUT, side))}`);
      }

      if (measure) {
        // oxlint-disable-next-line no-await-in-loop -- one side at a time
        console.log(`${label}: ${await measureSide({ checkout, environment, measure, name })}`);
      }
    } finally {
      // oxlint-disable-next-line no-await-in-loop -- one side's servers at a time
      await stopStack(stack);
    }

    if (name === "base") {
      // oxlint-disable-next-line no-await-in-loop -- puts the base back before this branch's side
      await prepareBase({ base, commit: baseCommit, owner: REPOSITORY, setUp: noSetUp });
    }
  }
}

async function noSetUp(): Promise<void> {
  // The run already set the base up before its first side.
}

/** Whether any pair of pictures differs, once both sides are captured. */
export async function picturesDiffer(): Promise<boolean> {
  const [before, after] = await Promise.all([
    readCapture(join(OUT, "before")),
    readCapture(join(OUT, "after")),
  ]);

  const changes = await compareSides(OUT, { after, before });
  return changes.some(({ change }) => Boolean(change.box));
}
