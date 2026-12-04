import { appendFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  REAL_VOICE_CASES,
  REAL_VOICE_DIR,
  type RealVoiceCase,
} from "@/tasks/assess-pronunciation/real-voice-cases";
import { hearSpokenSentence } from "@zoonk/core/library/language/_utils/hear-spoken-sentence";

type GradedRun = {
  error?: string;
  flagged: string[];
  id: string;
  isCorrect: boolean;
  ms: number;
  run: number;
  transcript: string;
};

const { values } = parseArgs({
  options: {
    concurrency: { default: "8", type: "string" },
    only: { type: "string" },
    out: { type: "string" },
    runs: { default: "2", type: "string" },
  },
});

const runs = Number(values.runs);
const concurrency = Number(values.concurrency);

if (!(runs > 0 && concurrency > 0)) {
  throw new Error("--runs and --concurrency must be positive numbers.");
}

const cases = REAL_VOICE_CASES.filter((testCase) => testCase.id.startsWith(values.only ?? ""));

function print(line: string) {
  process.stdout.write(`${line}\n`);
}

function bare(word: string): string {
  return word.toLocaleLowerCase().replaceAll(/[^\p{L}\p{N}']/gu, "");
}

async function grade(testCase: RealVoiceCase, run: number): Promise<GradedRun> {
  const bytes = new Uint8Array(await readFile(path.join(REAL_VOICE_DIR, testCase.file)));
  const started = performance.now();

  try {
    const { match, transcript } = await hearSpokenSentence({
      audio: { bytes, mediaType: testCase.mediaType },
      expected: testCase.targetText,
      language: testCase.language,
      learnerLanguage: testCase.learnerLanguage,
      userId: "spoken-grading-bench",
    });

    const flagged = match.words
      .filter((word) => word.status !== "correct")
      .map((word) => word.text);

    return {
      flagged,
      id: testCase.id,
      isCorrect: match.isCorrect,
      ms: performance.now() - started,
      run,
      transcript,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      flagged: [],
      id: testCase.id,
      isCorrect: false,
      ms: performance.now() - started,
      run,
      transcript: "",
    };
  }
}

async function gradeAll(): Promise<GradedRun[]> {
  const jobs = cases.flatMap((testCase) =>
    Array.from({ length: runs }, (_, run) => () => grade(testCase, run)),
  );

  const results: GradedRun[] = [];

  async function worker() {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      // oxlint-disable-next-line no-await-in-loop -- Each worker grades one recording at a time.
      const result = await job();
      results.push(result);

      if (values.out) {
        // oxlint-disable-next-line no-await-in-loop -- Saved as each grade lands, so a stopped run keeps its results.
        await appendFile(values.out, `${JSON.stringify(result)}\n`);
      }
    }
  }

  if (values.out) {
    await writeFile(values.out, "");
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

function percentile(sorted: number[], share: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
}

const byId = new Map(cases.map((testCase) => [testCase.id, testCase]));

function describe(label: string, graded: GradedRun[]) {
  const answered = graded.filter((run) => !run.error);

  const clear = answered.filter((run) => {
    const testCase = byId.get(run.id);
    return testCase && testCase.flaggedWords.length === 0 && testCase.unscoredWords.length === 0;
  });

  const withSlips = answered.filter((run) => (byId.get(run.id)?.flaggedWords.length ?? 0) > 0);

  const slipWords = withSlips.flatMap((run) =>
    (byId.get(run.id)?.flaggedWords ?? []).map((word) => ({
      caught: run.flagged.map((flagged) => bare(flagged)).includes(bare(word)),
    })),
  );

  const wrongFlags = answered.flatMap((run) => {
    const testCase = byId.get(run.id);

    const allowed = new Set(
      [...(testCase?.flaggedWords ?? []), ...(testCase?.unscoredWords ?? [])].map((word) =>
        bare(word),
      ),
    );

    return run.flagged.filter((word) => !allowed.has(bare(word)));
  });

  const ms = answered.map((run) => run.ms).toSorted((left, right) => left - right);
  const rejected = clear.filter((run) => !run.isCorrect).length;
  const caught = slipWords.filter((word) => word.caught).length;

  print(
    [
      `${label}: ${graded.length} grades, ${graded.length - answered.length} failed`,
      `  right readings marked wrong: ${rejected}/${clear.length} (${((100 * rejected) / Math.max(1, clear.length)).toFixed(1)}%)`,
      `  slipped words caught: ${caught}/${slipWords.length}`,
      `  words flagged that were said right: ${wrongFlags.length}`,
      `  wait: p50 ${(percentile(ms, 0.5) / 1000).toFixed(1)} s, p90 ${(percentile(ms, 0.9) / 1000).toFixed(1)} s`,
    ].join("\n"),
  );
}

const graded = await gradeAll();

describe("All", graded);

for (const prefix of new Set(
  cases.map((testCase) => testCase.id.split("-").slice(0, 2).join("-")),
)) {
  describe(
    prefix,
    graded.filter((run) => run.id.startsWith(prefix)),
  );
}

for (const run of graded.toSorted(
  (left, right) => left.id.localeCompare(right.id) || left.run - right.run,
)) {
  const testCase = byId.get(run.id);
  const expected = testCase?.flaggedWords.map((word) => bare(word)) ?? [];
  const flagged = run.flagged.map((word) => bare(word));
  const unscored = new Set(testCase?.unscoredWords.map((word) => bare(word)));
  const scoredFlags = flagged.filter((word) => !unscored.has(word));

  if (
    run.error ||
    scoredFlags.length !== expected.length ||
    scoredFlags.some((word) => !expected.includes(word))
  ) {
    print(
      `  ${run.id}#${run.run}: expected ${JSON.stringify(testCase?.flaggedWords)} flagged ${JSON.stringify(run.flagged)} heard "${run.transcript}"${run.error ? ` error ${run.error}` : ""}`,
    );
  }
}
