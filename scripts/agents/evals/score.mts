/* oxlint-disable no-console -- The eval's CLI prints through this. */
import { type EvalCase, type Verdict } from "./types.mts";

export type Result = {
  account: string;
  case: string;
  checks: { name: string; verdict: Verdict }[];
  failedCalls: number;
  invalid?: string;
  outOfTime: boolean;
  run: number;
  seconds: number;
  toolCalls: number;
};

const CASE_WIDTH = 18;
const CHECK_WIDTH = 46;
const PERCENT = 100;

function median(numbers: number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function verdictsOf(results: Result[], check: string): Verdict[] {
  return results
    .map(({ checks }) => checks.find(({ name }) => name === check)?.verdict ?? null)
    .filter((verdict) => verdict !== null);
}

export function printRun(result: Result) {
  const failures = result.checks.filter(({ verdict }) => typeof verdict === "string");
  const outcome = failures.length > 0 ? "FAIL" : "pass";

  console.log(
    `${result.invalid ? "void" : outcome} ${result.case} ${result.run} (${result.seconds} s, ${result.toolCalls} calls, ${result.failedCalls} failed${result.outOfTime ? ", ran out of time" : ""})`,
  );

  for (const { name, verdict } of failures) {
    console.log(`     ${name}: ${verdict}`);
  }
}

export function printTable(cases: EvalCase[], results: Result[]) {
  const valid = results.filter(({ invalid }) => !invalid);
  console.log(`\n${"case".padEnd(CASE_WIDTH)}${"check".padEnd(CHECK_WIDTH)}passed`);

  const all = cases.flatMap(({ checks, name }) =>
    checks.flatMap((check) => {
      const own = valid.filter((result) => result.case === name);
      const verdicts = verdictsOf(own, check.name);
      const good = verdicts.filter((verdict) => verdict === true).length;
      const score = verdicts.length === 0 ? "not reached" : `${good}/${verdicts.length}`;
      console.log(`${name.padEnd(CASE_WIDTH)}${check.name.padEnd(CHECK_WIDTH)}${score}`);
      return verdicts;
    }),
  );

  const passed = all.filter((verdict) => verdict === true).length;
  const share = Math.round((passed / Math.max(all.length, 1)) * PERCENT);
  const failedCalls = valid.reduce((sum, run) => sum + run.failedCalls, 0);

  console.log(
    `\nScore ${share}% (${passed}/${all.length} checks). ${valid.length} runs: ${failedCalls} failed tool calls, median ${median(valid.map((run) => run.toolCalls))} calls and ${median(valid.map((run) => run.seconds))} s a run.`,
  );

  if (valid.length < results.length) {
    const reason = results.find(({ invalid }) => invalid)?.invalid;
    console.log(`${results.length - valid.length} runs didn't count: ${reason}`);
  }
}
