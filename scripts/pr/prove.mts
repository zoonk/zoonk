/* oxlint-disable no-console -- This CLI says what it ran on each side and what it proved. */
import { mkdir } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { waitForTurn } from "../dev/queue.mts";
import { baseCheckoutOf, lockBase, prepareBase, removeBase } from "./prove-base.mts";
import { OUT, PROOF, ProveError, REPOSITORY, git, runLogged, shortSha } from "./prove-shell.mts";
import { type Measure, type Pictures, captureEachSide, picturesDiffer } from "./prove-sides.mts";
import { writeSection } from "./section.mts";

const USAGE = `Usage: pnpm pr:prove <path...> | --steps <file> [capture options]
       pnpm pr:prove --measure <path...> [--email <address>]
       pnpm pr:prove base | --clean

Runs the same captures or page measurements on the base (the merge base with origin/main) and on
this branch's commit, the same way, and writes tmp/pr-media/media.md, the Proof section. No side is
taken by hand. The base runs in a checkout of its own that this command keeps warm for its next run:
pnpm pr:prove base sets it up and prints its path, --clean removes it. zoonk-commit's "Show the
change" says when to use it.

  --steps <file>      capture with the file's default export, as pnpm pr:capture does
  --email <address>   sign in as this seeded learner on both sides
  --persona <args>    sign in as a learner pnpm dev:persona <args> makes on each side, for steps
                      that change what the learner has
  --app <name>        the app to serve, capture and measure (main); sites opens the seeded
                      company's page, and /dashboard as company-owner@zoonk.test
  --video, --viewports <list> (phone,laptop), --schemes <list> (light)
                      as pnpm pr:capture
  --measure           measure the paths with pnpm verify:pages on each side instead of capturing
                      them; this branch's report compares itself with the base's
  --pages=<flags>     more verify:pages flags for both --measure runs, such as --pages="--throttle"
  --base <ref>        compare with this commit instead of the merge base

Exits 0 when the proof is ready, 1 when both sides ran and no picture differs, and 2 when a side
couldn't be prepared or run.`;

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        app: { default: "main", type: "string" },
        base: { type: "string" },
        clean: { default: false, type: "boolean" },
        email: { type: "string" },
        help: { default: false, short: "h", type: "boolean" },
        measure: { default: false, type: "boolean" },
        pages: { type: "string" },
        persona: { type: "string" },
        schemes: { default: "light", type: "string" },
        steps: { type: "string" },
        video: { default: false, type: "boolean" },
        viewports: { default: "phone,laptop", type: "string" },
      },
    });
  } catch (error) {
    throw new ProveError(2, `${String(error)}\n\n${USAGE}`);
  }
}

type Values = ReturnType<typeof readArguments>["values"];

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

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/u;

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
      !TEST_FILE.test(path) &&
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

type Request = { measure?: Measure; pictures?: Pictures; printBase: boolean };

async function readRequest(values: Values, positionals: string[]): Promise<Request> {
  const printBase = positionals[0] === "base";
  const paths = printBase ? [] : positionals;
  const pictures = picturesOf(values, paths);
  const flags = values.pages?.split(/\s+/u).filter(Boolean) ?? [];

  const measure = values.measure
    ? { app: values.app, email: values.email, flags, paths }
    : undefined;

  if (!printBase && !pictures && !measure) {
    throw new ProveError(2, `Name paths or --steps.\n\n${USAGE}`);
  }

  if (measure && paths.length === 0) {
    throw new ProveError(2, "--measure needs the paths to measure.");
  }

  return { measure, pictures, printBase };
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
  const { measure, pictures } = request;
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

    console.log(await writeSection({ out: OUT, repository: REPOSITORY }));

    if (pictures && !(await picturesDiffer())) {
      console.error("No pair of pictures differs between the base and this branch.");
      return 1;
    }

    return 0;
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
