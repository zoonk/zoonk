import { readDatasetImage } from "@/lib/image-files";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { TASK_WAITS } from "@zoonk/ai/task-waits";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { listMindMapTexts } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { compareMindMapText } from "@zoonk/ai/tasks/mind-maps/mind-map-text";
import { type MindMapDecisionOutput, checkMindMapByDecision } from "./decision";
import {
  type MindMapCheckExpected,
  type MindMapCheckInput,
  type PictureError,
  TEST_CASES,
} from "./test-cases";

const TASK_ID = "mind-map-check";

type MindMapCheckOutput = Awaited<ReturnType<typeof checkMindMapImage>>["data"];

const MAX_SCORE = 10;
const MIN_SCORE = 1;
const POINTS_PER_MISSED_ERROR = 2;
const POINTS_PER_FALSE_ALARM = 1;

/** Production shows a picture with up to two wrong words (`MAX_UNKNOWN_WORDS` in mind-map-text). */
const MAX_SLIPS = 2;

function normalize(word: string): string {
  return word.normalize("NFC").toLocaleLowerCase();
}

function editDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 0; i < a.length; i += 1) {
    let diagonal = previous[0] ?? 0;
    previous[0] = i + 1;

    for (let j = 0; j < b.length; j += 1) {
      const above = previous[j + 1] ?? 0;
      const left = previous[j] ?? 0;
      previous[j + 1] = Math.min(above + 1, left + 1, diagonal + (a[i] === b[j] ? 0 : 1));
      diagonal = above;
    }
  }

  return previous[b.length] ?? 0;
}

/** A reader may letter a garbled word a little differently than we did; it still caught it. */
function isSameMisspelling({ read, shown }: { read: string; shown: string }): boolean {
  return (
    editDistance(normalize(read), normalize(shown)) <= Math.max(1, Math.floor(shown.length / 4))
  );
}

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

function applyError(line: string, error: PictureError): string {
  if (!error.right || (error.within && !line.includes(error.within))) {
    return line;
  }

  const word = new RegExp(
    `(?<![\\p{L}\\p{M}])${escapeRegExp(error.right)}(?![\\p{L}\\p{M}])`,
    "giu",
  );

  return line.replaceAll(word, error.shown);
}

/** What production's own comparison finds when the picture is read perfectly. */
function readPerfectly({
  errors,
  input,
}: {
  errors: readonly PictureError[];
  input: MindMapCheckInput;
}) {
  const expected = listMindMapTexts(input);

  const lines = expected.map((line) =>
    errors.reduce((text, error) => applyError(text, error), line),
  );

  const extras = errors.filter((error) => !error.right).map((error) => error.shown);

  return compareMindMapText({
    expected,
    language: input.language,
    transcript: [...lines, ...extras],
  });
}

/** Production keeps a clean first drawing, redraws one with slips and drops one that fails. */
function toLabel({
  missing,
  passed,
  unknown,
}: {
  missing: readonly string[];
  passed: boolean;
  unknown: readonly string[];
}): string {
  if (!passed) {
    return "fail";
  }

  return missing.length + unknown.length === 0 ? "clean" : "slips";
}

function hasWord({ line, word }: { line: string; word: string }): boolean {
  return new RegExp(`(?<![\\p{L}\\p{M}])${escapeRegExp(word)}(?![\\p{L}\\p{M}])`, "iu").test(line);
}

/**
 * A decision model names lines, not words: an error counts as caught when a line holding its right
 * word is flagged, an extra word when it says the picture has text beyond the map's. Each flagged
 * line stands for one wrong word in production's call.
 */
function scoreDecision({
  errors,
  input,
  output,
  unsure,
}: {
  errors: readonly PictureError[];
  input: MindMapCheckInput;
  output: MindMapDecisionOutput;
  unsure: readonly string[];
}) {
  const perfect = readPerfectly({ errors, input });
  const lines = listMindMapTexts(input);

  const linesOf = (error: PictureError) =>
    lines.filter(
      (line) =>
        hasWord({ line, word: error.right }) && (!error.within || line.includes(error.within)),
    );

  const isCaught = (error: PictureError) =>
    error.right
      ? linesOf(error).some((line) => output.flaggedLines.includes(line))
      : output.extraText;

  const caught = errors.filter((error) => isCaught(error));
  const errorLines = new Set(errors.flatMap((error) => (error.right ? linesOf(error) : [])));

  const isUnsure = (line: string) =>
    line
      .split(/\s+/u)
      .some((word) => unsure.some((shown) => isSameMisspelling({ read: word, shown })));

  const falseLines = output.flaggedLines.filter((line) => !errorLines.has(line) && !isUnsure(line));
  const falseExtra = output.extraText && !errors.some((error) => !error.right);
  const mistakes = output.flaggedLines.length + (output.extraText ? 1 : 0);
  const missed = errors.length - caught.length;
  const falseAlarms = falseLines.length + (falseExtra ? 1 : 0);

  let predicted = "clean";

  if (mistakes > MAX_SLIPS) {
    predicted = "fail";
  } else if (mistakes > 0) {
    predicted = "slips";
  }

  const conclusion = [
    `Caught ${caught.length} of ${errors.length} picture errors.`,
    missed > 0 &&
      `Missed: ${errors
        .filter((error) => !caught.includes(error))
        .map((error) => `'${error.shown || error.right}'`)
        .join(", ")}.`,
    falseLines.length > 0 &&
      `Flagged right lines: ${falseLines.map((line) => `'${line}'`).join(", ")}.`,
    falseExtra && "Called extra text where there is none.",
    `Expected ${toLabel(perfect)}; got ${predicted}.`,
  ]
    .filter((line) => typeof line === "string")
    .join(" ");

  return {
    ...createFixedScore({
      conclusion,
      score: Math.max(
        MIN_SCORE,
        MAX_SCORE - POINTS_PER_MISSED_ERROR * missed - POINTS_PER_FALSE_ALARM * falseAlarms,
      ),
    }),
    classification: { expected: toLabel(perfect), predicted },
  };
}

const scoreMindMapCheck: TaskScorer<MindMapCheckExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no expected picture errors.`);
  }

  const input = testCase.userInput as MindMapCheckInput;
  const { errors, unsure = [] } = testCase.expected;
  const parsed = JSON.parse(output) as MindMapCheckOutput | MindMapDecisionOutput;

  if ("flaggedLines" in parsed) {
    return scoreDecision({ errors, input, output: parsed, unsure });
  }

  const verdict = parsed;
  const perfect = readPerfectly({ errors, input });

  const misspelled = errors.filter((error) => error.shown);
  const leftOut = errors.filter((error) => !error.shown);

  const caught = misspelled.filter((error) =>
    verdict.unknown.some((read) => isSameMisspelling({ read, shown: error.shown })),
  );

  const caughtLeftOut = leftOut.filter((error) => verdict.missing.includes(normalize(error.right)));

  const falseUnknown = verdict.unknown.filter(
    (read) =>
      ![...misspelled.map((error) => error.shown), ...unsure].some((shown) =>
        isSameMisspelling({ read, shown }),
      ),
  );

  const falseMissing = verdict.missing.filter((word) => !perfect.missing.includes(word));
  const missed = misspelled.length + leftOut.length - caught.length - caughtLeftOut.length;
  const falseAlarms = falseUnknown.length + falseMissing.length;

  const conclusion = [
    `Caught ${caught.length + caughtLeftOut.length} of ${errors.length} picture errors.`,
    missed > 0 &&
      `Missed: ${errors
        .filter((error) => !caught.includes(error) && !caughtLeftOut.includes(error))
        .map((error) => `'${error.shown || error.right}'`)
        .join(", ")}.`,
    falseUnknown.length > 0 &&
      `Flagged right words: ${falseUnknown.map((word) => `'${word}'`).join(", ")}.`,
    falseMissing.length > 0 &&
      `Called present words missing: ${falseMissing.map((word) => `'${word}'`).join(", ")}.`,
    `Expected ${toLabel(perfect)}; got ${toLabel(verdict)}.`,
  ]
    .filter((line) => typeof line === "string")
    .join(" ");

  return {
    ...createFixedScore({
      conclusion,
      score: Math.max(
        MIN_SCORE,
        MAX_SCORE - POINTS_PER_MISSED_ERROR * missed - POINTS_PER_FALSE_ALARM * falseAlarms,
      ),
    }),
    classification: { expected: toLabel(perfect), predicted: toLabel(verdict) },
  };
};

async function generate({
  imageFile,
  language,
  model,
  reasoning,
  structure,
  useFallback,
}: MindMapCheckInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const data = await readDatasetImage({ fileName: imageFile, taskId: TASK_ID });

  const result = await checkMindMapImage({
    image: { data, mediaType: "image/webp" },
    language,
    model,
    reasoning,
    structure,
    useFallback,
    wait: TASK_WAITS[TASK_ID],
  });

  return {
    data: result.data,
    systemPrompt: "",
    usage: {
      inputTokens: result.provenance.usage.inputTokens,
      outputTokens: result.provenance.usage.outputTokens,
    },
    userPrompt: imageFile,
  };
}

export const mindMapCheckTask: Task<
  MindMapCheckInput,
  MindMapCheckOutput | MindMapDecisionOutput,
  MindMapCheckExpected
> = {
  description:
    "Read a drawn mind map back word for word so code can find misspelled, extra and missing words: code-scored against what each picture really letters",
  evaluate: checkMindMapByDecision,
  generate,
  id: TASK_ID,
  name: "Mind map check",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a drawn map is redrawn, and the next drawing gets its corrections",
    reason:
      "A missed misspelling is learned as written; a false alarm pays for a redraw and can take the picture down",
    waits:
      "Nobody for a chapter's map, which is already shown; a map someone asked for shows once its check is done",
  },
  score: scoreMindMapCheck,
  testCases: TEST_CASES,
};
