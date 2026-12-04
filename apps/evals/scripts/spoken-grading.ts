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
  heardNothing: boolean;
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

function positiveInteger(flag: string, value: string): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`--${flag} must be a whole number of at least 1, not "${value}".`);
  }

  return parsed;
}

const runs = positiveInteger("runs", values.runs);
const concurrency = positiveInteger("concurrency", values.concurrency);
const cases = REAL_VOICE_CASES.filter((testCase) => testCase.id.startsWith(values.only ?? ""));

if (cases.length === 0) {
  throw new Error(`No recording's id starts with "${values.only}".`);
}

const byId = new Map(cases.map((testCase) => [testCase.id, testCase]));

function print(line: string) {
  process.stdout.write(`${line}\n`);
}

function bare(word: string): string {
  return word
    .toLocaleLowerCase()
    .replaceAll(/[^\p{L}\p{N}']/gu, "")
    .replaceAll(/^'+|'+$/gu, "");
}

/** Matches the call in `gradeSpokenRecording`, so the bench measures what a lesson grades. */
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

    return {
      flagged: match.words.filter((word) => word.status !== "correct").map((word) => word.text),
      heardNothing: !match.normalizedHeard,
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
      heardNothing: false,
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

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker()));
  return results;
}

function share(count: number, total: number): string {
  return total === 0 ? "n/a" : `${count}/${total} (${((100 * count) / total).toFixed(1)}%)`;
}

function seconds(sorted: number[], at: number): string {
  const ms = sorted[Math.min(sorted.length - 1, Math.floor(at * sorted.length))];
  return ms === undefined ? "n/a" : `${(ms / 1000).toFixed(1)} s`;
}

function labels(testCase?: RealVoiceCase) {
  return {
    scoredWords: new Set(testCase?.flaggedWords.map((word) => bare(word))),
    unscoredWords: new Set(testCase?.unscoredWords.map((word) => bare(word))),
  };
}

function describe(label: string, graded: GradedRun[]) {
  const answered = graded.filter((run) => !run.error);
  const heard = answered.filter((run) => !run.heardNothing);

  const clear = answered.filter((run) => {
    const testCase = byId.get(run.id);
    return testCase?.flaggedWords.length === 0 && testCase.unscoredWords.length === 0;
  });

  const wrongWords = answered.flatMap((run) => {
    const flagged = new Set(run.flagged.map((word) => bare(word)));

    return [...labels(byId.get(run.id)).scoredWords].map(
      (word) => !run.heardNothing && flagged.has(word),
    );
  });

  const flaggedRightWords = heard.flatMap((run) => {
    const { scoredWords, unscoredWords } = labels(byId.get(run.id));

    return run.flagged.filter(
      (word) => !scoredWords.has(bare(word)) && !unscoredWords.has(bare(word)),
    );
  });

  const ms = answered.map((run) => run.ms).toSorted((left, right) => left - right);

  print(
    [
      `${label}: ${graded.length} grades, ${graded.length - answered.length} failed`,
      `  right readings marked wrong: ${share(clear.filter((run) => !run.isCorrect && !run.heardNothing).length, clear.length)}`,
      `  right readings heard as silence: ${share(clear.filter((run) => run.heardNothing).length, clear.length)}`,
      `  wrong words caught: ${share(wrongWords.filter(Boolean).length, wrongWords.length)}`,
      `  words flagged that were said right: ${flaggedRightWords.length}`,
      `  wait: p50 ${seconds(ms, 0.5)}, p90 ${seconds(ms, 0.9)}`,
    ].join("\n"),
  );
}

function isOffLabel(run: GradedRun): boolean {
  const { scoredWords, unscoredWords } = labels(byId.get(run.id));
  const flagged = run.flagged.map((word) => bare(word)).filter((word) => !unscoredWords.has(word));

  return (
    Boolean(run.error) ||
    run.heardNothing ||
    flagged.length !== scoredWords.size ||
    flagged.some((word) => !scoredWords.has(word))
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

const offLabel = graded
  .filter((answer) => isOffLabel(answer))
  .toSorted((left, right) => left.id.localeCompare(right.id) || left.run - right.run);

for (const run of offLabel) {
  const outcome = run.error
    ? `failed: ${run.error}`
    : `flagged ${JSON.stringify(run.flagged)} heard "${run.transcript}"`;

  print(
    `  ${run.id}#${run.run}: expected ${JSON.stringify(byId.get(run.id)?.flaggedWords)} ${outcome}`,
  );
}

if (graded.some((run) => run.error)) {
  process.exitCode = 1;
}
