/* oxlint-disable no-console -- This CLI says what it ran on each side and what it proved. */
import { mkdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { waitForTurn } from "../dev/queue.mts";
import { baseCheckoutOf, lockBase, prepareBase, removeBase } from "./prove-base.mts";
import { isTestSupport } from "./prove-overlay.mts";
import { OUT, PROOF, ProveError, REPOSITORY, runLogged, shortSha } from "./prove-shell.mts";
import { type Measure, type Pictures, captureEachSide, picturesDiffer } from "./prove-sides.mts";
import { planTest, proveTest } from "./prove-test.mts";
import { git } from "./provenance.mts";
import { writeSection } from "./section.mts";

const USAGE = `Usage: pnpm pr:prove --test <file> [-t <title>] [--assert-line <n>]
       pnpm pr:prove <path...> | --steps <file> [capture options]
       pnpm pr:prove --test <file> <path...> | --steps <file>     both, in one run
       pnpm pr:prove --measure <path...> [--email <address>]
       pnpm pr:prove base | --clean

Runs the same test, captures or page measurements on the base (the merge base with origin/main)
and on this branch's commit, the same way, and writes tmp/pr-media/media.md, the Proof section,
once every picture in it passes pnpm pr:media check. No side is taken by hand. The base runs in a
checkout of its own that this command keeps warm for its next run: pnpm pr:prove base sets it up and
prints its path, --clean removes it. zoonk-commit's "Show the change" says when to use it.

A test proves a fix when the line that checks the bug fails on the base and the whole test passes
on this branch. That line is the test's only expect, or --assert-line, and it sits in a straight
line of the test's body (no loop, branch, try or helper), so a pass shows it ran. The test file and
the test helpers this branch changed are copied onto the base, committed or not, so a one-off test
that won't be kept proves a fix too.

  --test <file>       a Playwright E2E test (apps/main/e2e, apps/api/e2e) or a Vitest test (the
                      player's browser tests, database and unit tests)
  -t <title>          the test, by part of its title, when the file holds more than one
  --assert-line <n>   the line that checks the bug, when the test has more than one expect
  --steps <file>      capture with the file's default export, as pnpm pr:capture does
  --email <address>   sign in as this seeded learner on both sides
  --persona <args>    sign in as a learner pnpm dev:persona <args> makes on each side, for steps
                      that change what the learner has
  --video, --viewports <list> (phone,laptop), --schemes <list> (light), --app <name> (main)
                      as pnpm pr:capture
  --measure           measure the paths with pnpm verify:pages on each side instead of capturing
                      them; this branch's report compares itself with the base's
  --pages=<flags>     more verify:pages flags for both --measure runs, such as --pages="--throttle"
  --base <ref>        compare with this commit instead of the merge base

Exits 0 when the proof is ready, 1 when both sides ran and the difference isn't there, 2 when a side
couldn't be prepared or run, 3 when the test gave no verdict that can be trusted (the message says
why), and 4 when both sides were captured and the pictures still need their read (pnpm pr:media
tiles, then pnpm pr:media read writes media.md).`;

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        app: { default: "main", type: "string" },
        "assert-line": { type: "string" },
        base: { type: "string" },
        clean: { default: false, type: "boolean" },
        email: { type: "string" },
        help: { default: false, short: "h", type: "boolean" },
        measure: { default: false, type: "boolean" },
        pages: { type: "string" },
        persona: { type: "string" },
        schemes: { default: "light", type: "string" },
        steps: { type: "string" },
        t: { type: "string" },
        test: { type: "string" },
        video: { default: false, type: "boolean" },
        viewports: { default: "phone,laptop", type: "string" },
      },
    });
  } catch (error) {
    throw new ProveError(2, `${String(error)}\n\n${USAGE}`);
  }
}

type Values = ReturnType<typeof readArguments>["values"];

const EXIT_NOT_READ = 4;
const LISTED_FILES = 5;

async function resolveBase(ref: string | undefined): Promise<string> {
  try {
    return ref
      ? await git(REPOSITORY, ["rev-parse", "--verify", `${ref}^{commit}`])
      : await git(REPOSITORY, ["merge-base", "HEAD", "origin/main"]);
  } catch {
    throw new ProveError(2, `${ref ?? "The merge base with origin/main"} isn't a commit here.`);
  }
}

/** A change outside test files must be committed, so "this branch" is a commit the proof can name. */
async function requireCommitted(): Promise<void> {
  const [changed, untracked] = await Promise.all([
    git(REPOSITORY, ["diff", "--name-only", "HEAD"]),
    git(REPOSITORY, ["ls-files", "--others", "--exclude-standard"]),
  ]);

  // Test files can't change what the product does, nor can documents outside the apps and
  // packages, where Markdown is also a prompt the code reads.
  const dirty = [...changed.split("\n"), ...untracked.split("\n")].filter(
    (path) =>
      path &&
      !isTestSupport(path) &&
      !(path.endsWith(".md") && !/^(?:apps|packages)\//u.test(path)),
  );

  if (dirty.length > 0) {
    throw new ProveError(
      2,
      `Commit the change first, so the proof names the commit it ran on. Uncommitted: ${dirty.slice(0, LISTED_FILES).join(", ")}`,
    );
  }
}

/** The queue can hold a run for minutes, and the proof names the commit it read at the start. */
async function requireUnmoved(headCommit: string): Promise<void> {
  const head = await git(REPOSITORY, ["rev-parse", "HEAD"]);

  if (head !== headCommit) {
    throw new ProveError(
      2,
      `This branch moved to ${shortSha(head)} while the run waited: run it again.`,
    );
  }

  await requireCommitted();
}

function picturesOf(values: Values, paths: string[]): Pictures | undefined {
  if (values.measure || (paths.length === 0 && !values.steps)) {
    return undefined;
  }

  return {
    options: {
      app: values.app,
      email: values.email,
      paths,
      schemes: values.schemes,
      steps: values.steps ? resolve(values.steps) : undefined,
      video: values.video,
      viewports: values.viewports,
      wait: false,
    },
    persona: values.persona,
  };
}

function setUpWith(environment: NodeJS.ProcessEnv) {
  return async (path: string) => {
    console.log(`Setting up the base checkout in ${path}; the first run takes a few minutes…`);
    const log = join(PROOF, "base-setup.log");

    const code = await runLogged({
      args: ["exec", "node", "scripts/worktree/setup.mts"],
      checkout: path,
      environment,
      log,
    });

    if (code !== 0) {
      throw new ProveError(
        2,
        `Setting up the base checkout failed. Its output: ${relative(REPOSITORY, log)}`,
      );
    }
  };
}

type Request = {
  measure?: Measure;
  pictures?: Pictures;
  plan?: Awaited<ReturnType<typeof planTest>>;
  printBase: boolean;
};

async function readRequest(values: Values, positionals: string[]): Promise<Request> {
  const printBase = positionals[0] === "base";
  const paths = printBase ? [] : positionals;
  const pictures = picturesOf(values, paths);
  const flags = values.pages?.split(/\s+/u).filter(Boolean) ?? [];
  const measure = values.measure ? { email: values.email, flags, paths } : undefined;

  if (!printBase && !values.test && !pictures && !measure) {
    throw new ProveError(2, `Name a test, paths or --steps.\n\n${USAGE}`);
  }

  if (measure && paths.length === 0) {
    throw new ProveError(2, "--measure needs the paths to measure.");
  }

  const plan = values.test
    ? await planTest({
        assertLine: values["assert-line"] ? Number(values["assert-line"]) : undefined,
        file: values.test,
        grep: values.t,
      })
    : undefined;

  return { measure, pictures, plan, printBase };
}

function baseLabelOf({ commit, ref }: { commit: string; ref?: string }): string {
  if (ref === undefined) {
    return "`main`";
  }

  return commit.startsWith(ref) ? "the base" : `\`${ref}\``;
}

async function runRequest({
  baseCommit,
  baseLabel,
  headCommit,
  request,
}: {
  baseCommit: string;
  baseLabel: string;
  headCommit: string;
  request: Request;
}): Promise<number> {
  const { measure, pictures, plan } = request;
  const base = baseCheckoutOf(REPOSITORY);
  const turn = await waitForTurn();
  const environment = { ...process.env, ...turn?.environment };
  const release = lockBase(base);
  const setUp = setUpWith(environment);
  const prepare = async () => prepareBase({ base, commit: baseCommit, owner: REPOSITORY, setUp });

  try {
    await mkdir(PROOF, { recursive: true });

    if (!request.printBase) {
      await requireUnmoved(headCommit);
    }

    if (request.printBase) {
      await prepare();
      console.log(base.path);
      return 0;
    }

    if (plan) {
      await proveTest({ base, baseCommit, baseLabel, environment, headCommit, plan, setUp });
    }

    if (pictures || measure) {
      await prepare();

      await captureEachSide({
        base,
        baseCommit,
        baseLabel,
        environment,
        headCommit,
        measure,
        pictures,
      });
    }

    const { report, written } = await writeSection({ out: OUT, repository: REPOSITORY });
    console.log(report);

    if (pictures && !(await picturesDiffer())) {
      console.error("No pair of pictures differs between the base and this branch.");
      return 1;
    }

    // The pictures in tmp/pr-media, from this run or an earlier one, still need the gate.
    return written ? 0 : EXIT_NOT_READ;
  } finally {
    release();
    turn?.release();
  }
}

async function main(values: Values, positionals: string[]): Promise<number> {
  if (values.clean) {
    const base = baseCheckoutOf(REPOSITORY);
    const release = lockBase(base);
    await removeBase({ base, owner: REPOSITORY }).finally(release);
    console.log(`Removed ${base.path}.`);
    return 0;
  }

  const request = await readRequest(values, positionals);

  const [baseCommit, headCommit] = await Promise.all([
    resolveBase(values.base),
    git(REPOSITORY, ["rev-parse", "HEAD"]),
  ]);

  if (!request.printBase) {
    await requireCommitted();
  }

  console.log(
    `Base: ${shortSha(baseCommit)} (${values.base ?? "merge base with origin/main"}). This branch: ${shortSha(headCommit)}.`,
  );

  const baseLabel = baseLabelOf({ commit: baseCommit, ref: values.base });
  return runRequest({ baseCommit, baseLabel, headCommit, request });
}

try {
  const { positionals, values } = readArguments();
  process.exitCode = values.help ? 0 : await main(values, positionals);

  if (values.help) {
    console.log(USAGE);
  }
} catch (error) {
  if (!(error instanceof ProveError)) {
    throw error;
  }

  console.error(error.message);
  process.exitCode = error.exit;
}
