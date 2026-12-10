/* oxlint-disable no-console -- Says which side is running, since a side can take minutes. */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { type BaseCheckout, prepareBase } from "./prove-base.mts";
import { type TestCase, findTestCases, titleText } from "./prove-cases.mts";
import { applyOverlay, readOverlay } from "./prove-overlay.mts";
import { runnerFor } from "./prove-runner.mts";
import { OUT, PROOF, ProveError, REPOSITORY, runLogged } from "./prove-shell.mts";
import {
  type SideOutcome,
  type SideReport,
  failureDetail,
  judgeSide,
  selectCase,
  verdictOf,
} from "./prove-verdict.mts";
import { PROOF_SUMMARY, type ProofSummary } from "./section.mts";

type TestPlan = { case: TestCase; file: string; line: number };

const SIDE_NAME = { base: "the base", head: "this branch" } as const;

/** Picks the test and the line that must fail before anything runs, from this branch's file. */
export async function planTest({
  assertLine,
  file,
  grep,
}: {
  assertLine?: number;
  file: string;
  grep?: string;
}): Promise<TestPlan> {
  const relativePath = relative(REPOSITORY, resolve(file));

  if (relativePath.startsWith("..") || !existsSync(join(REPOSITORY, relativePath))) {
    throw new ProveError(2, `${file} isn't a file in this checkout.`);
  }

  const source = await readFile(join(REPOSITORY, relativePath), "utf8");

  const selected = selectCase({
    assertLine,
    cases: findTestCases(relativePath, source),
    grep,
    relativePath,
  });

  if ("problem" in selected) {
    throw new ProveError(3, selected.problem);
  }

  return { case: selected.case, file: relativePath, line: selected.line };
}

function isSideReport(value: unknown): value is SideReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "tests" in value &&
    Array.isArray(value.tests) &&
    "loadErrors" in value &&
    Array.isArray(value.loadErrors)
  );
}

/** Runs the planned test in `checkout` and judges what the prove reporter wrote. */
async function runTest({
  checkout,
  environment,
  plan,
  side,
}: {
  checkout: string;
  environment: NodeJS.ProcessEnv;
  plan: TestPlan;
  side: "base" | "head";
}): Promise<{ log: string; outcome: SideOutcome }> {
  const runner = runnerFor({
    checkout,
    file: plan.file,
    line: plan.case.line,
    title: plan.case.titlePath.at(-1) ?? "",
  });

  if ("problem" in runner) {
    throw new ProveError(2, runner.problem);
  }

  const folder = join(PROOF, side);
  await rm(folder, { force: true, recursive: true });
  await mkdir(folder, { recursive: true });
  const report = join(folder, "report.json");
  const log = join(folder, "run.log");
  const output = `Its output: ${relative(REPOSITORY, log)}`;

  console.log(`Running ${plan.file}:${plan.case.line} on ${SIDE_NAME[side]}…`);

  let exit = 0;

  for (const [index, command] of runner.commands.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- each step needs the one before it
    exit = await runLogged({
      ...command,
      checkout,
      environment: { ...environment, ZOONK_PROVE_REPORT: report },
      log,
    });

    if (exit !== 0 && index < runner.commands.length - 1) {
      throw new ProveError(
        2,
        `On ${SIDE_NAME[side]}, pnpm ${command.args.join(" ")} failed. ${output}`,
      );
    }
  }

  if (!existsSync(report)) {
    throw new ProveError(2, `On ${SIDE_NAME[side]}, the test runner didn't start. ${output}`);
  }

  const parsed: unknown = JSON.parse(await readFile(report, "utf8"));

  if (!isSideReport(parsed)) {
    throw new ProveError(2, `On ${SIDE_NAME[side]}, the test runner wrote no report. ${output}`);
  }

  const outcome = judgeSide({
    line: plan.line,
    relativePath: plan.file,
    report: parsed,
    testCase: plan.case,
  });

  // A hook or teardown that fails after the test passed fails the run, not the test.
  if (outcome.kind === "passed" && exit !== 0) {
    return { log, outcome: { kind: "stopped", reason: "the runner failed after the test passed" } };
  }

  return { log, outcome };
}

/**
 * Runs the test on this branch, then, only when it passes here, on the base with this branch's
 * test files copied in, and records the verdict. Throws with exit 1 or 3 when it isn't proof.
 */
export async function proveTest({
  base,
  baseCommit,
  baseLabel,
  environment,
  headCommit,
  plan,
  setUp,
}: {
  base: BaseCheckout;
  baseCommit: string;
  baseLabel: string;
  environment: NodeJS.ProcessEnv;
  headCommit: string;
  plan: TestPlan;
  setUp: (path: string) => Promise<void>;
}): Promise<void> {
  // A section left from an earlier proof must not outlive this run's verdict.
  await Promise.all(
    [PROOF_SUMMARY, "media.md"].map(async (file) => rm(join(OUT, file), { force: true })),
  );

  const staged = join(PROOF, "overlay");
  await rm(staged, { force: true, recursive: true });

  // The files as they are now, so an edit during the run can't make the two sides differ.
  const overlay = await readOverlay({
    base: baseCommit,
    repository: REPOSITORY,
    target: plan.file,
  });

  const files = await applyOverlay({ from: REPOSITORY, overlay, to: staged });

  const head = await runTest({ checkout: REPOSITORY, environment, plan, side: "head" });

  if (head.outcome.kind !== "passed") {
    const verdict = verdictOf({ base: { kind: "passed" }, head: head.outcome });
    const reason = "reason" in verdict ? verdict.reason : "";
    throw new ProveError(verdict.exit, `${reason} Its output: ${relative(REPOSITORY, head.log)}`);
  }

  const owner = REPOSITORY;
  await prepareBase({ base, commit: baseCommit, owner, setUp });
  await applyOverlay({ from: staged, overlay, to: base.path });
  const baseRun = await runTest({ checkout: base.path, environment, plan, side: "base" });
  await prepareBase({ base, commit: baseCommit, owner, setUp });

  const verdict = verdictOf({ base: baseRun.outcome, head: head.outcome });

  await writeFile(
    join(PROOF, "proof.json"),
    `${JSON.stringify({ base: baseCommit, head: headCommit, overlay: files, plan, verdict }, null, 2)}\n`,
  );

  if (verdict.exit !== 0) {
    throw new ProveError(
      verdict.exit,
      `${verdict.reason} Its output: ${relative(REPOSITORY, baseRun.log)}`,
    );
  }

  const source = await readFile(join(staged, plan.file), "utf8");

  const summary: ProofSummary = {
    base: baseCommit,
    baseLabel,
    detail: failureDetail(verdict.base.error),
    file: plan.file,
    head: headCommit,
    line: verdict.base.line,
    source: source
      .split("\n")
      .slice(verdict.base.line - 1, plan.case.expectEnds[verdict.base.line] ?? verdict.base.line)
      .map((line) => line.trim())
      .join(" ")
      .replaceAll(" .", "."),
    title: titleText(plan.case.titlePath),
  };

  await writeFile(join(OUT, PROOF_SUMMARY), `${JSON.stringify(summary, null, 2)}\n`);

  console.log(
    `Proven: line ${verdict.base.line} fails on the base, and the test passes on this branch.`,
  );
}
