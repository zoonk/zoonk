import { isJsonObject } from "@zoonk/utils/json";
import { getReadingScripts, getStoredScript, inReadingScript } from "@zoonk/utils/reading-script";
import { segmentWords } from "@zoonk/utils/string";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { type SerializedStep } from "../../player/contracts/prepare-lesson-data";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";

type Tiles = ReadonlyMap<string, string>;

/** Each tile as every reader reads it, back to the tile as stored. */
function readTiles({ language, tiles }: { language: string; tiles: readonly string[] }): Tiles {
  const stored = getStoredScript(language);
  const scripts = getReadingScripts(language).filter((script) => script !== stored);

  return new Map(
    tiles.flatMap((tile) =>
      scripts.map((script) => [inReadingScript({ language, script, text: tile }), tile] as const),
    ),
  );
}

function toStored(texts: readonly string[], tiles: Tiles): string[] {
  return texts.map((text) => tiles.get(text) ?? text);
}

function getReadingTiles(exercise: SerializedStep): string[] {
  const sentence = exercise.sentence;

  return [
    ...exercise.wordBankOptions.map((option) => option.word),
    ...(sentence ? segmentWords(sentence.sentence) : []),
    ...(sentence?.otherSentenceOrders.flat() ?? []),
  ];
}

function getFillBlankTiles(exercise: SerializedStep): string[] {
  return [
    ...exercise.fillBlankOptions.map((option) => option.word),
    ...parseStepContent("fillBlank", exercise.content).answers,
  ];
}

function getMatchTiles(exercise: SerializedStep) {
  const { pairs } = parseStepContent("matchColumns", exercise.content);

  return {
    left: pairs.map((pair) => pair.left),
    right: [...pairs.map((pair) => pair.right), ...exercise.matchColumnsRightItems],
  };
}

function readStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

/**
 * What an activity's learner picks and sends back as text: a pattern table's endings. Glosses in
 * the learner's own language stay out, so one that reads like a tile ("a") can't stand in for it.
 */
function getActivityTiles(content: unknown): string[] {
  const fields = isJsonObject(content) && isJsonObject(content.fields) ? content.fields : null;

  if (!fields) {
    return [];
  }

  const rows = Array.isArray(fields.rows) ? fields.rows : [];

  return [
    ...readStrings(fields.choices),
    ...rows.flatMap((row) => (isJsonObject(row) ? readStrings([row.answer]) : [])),
  ];
}

function toStoredTexts(value: unknown, tiles: Tiles): unknown {
  if (typeof value === "string") {
    return tiles.get(value) ?? value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => toStoredTexts(item, tiles));
  }

  return typeof value === "object" && value !== null
    ? Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, toStoredTexts(item, tiles)]),
      )
    : value;
}

/** An activity's answer echoes the tiles it picked (a pattern table's ending), so each goes back to the screen's own. */
function storedActivityAnswer({
  answer,
  content,
  language,
}: {
  answer: LessonStepAnswer;
  content: unknown;
  language: string;
}): LessonStepAnswer {
  const tiles = readTiles({ language, tiles: getActivityTiles(content) });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the walk keeps the answer's shape and only rewrites strings.
  return toStoredTexts(answer, tiles) as LessonStepAnswer;
}

function storedExerciseAnswer({
  answer,
  exercise,
  language,
}: {
  answer: LessonStepAnswer;
  exercise: SerializedStep;
  language: string;
}): LessonStepAnswer {
  if (answer.kind === "reading" && exercise.kind === "reading") {
    const tiles = readTiles({ language, tiles: getReadingTiles(exercise) });
    return { ...answer, arrangedWords: toStored(answer.arrangedWords, tiles) };
  }

  if (answer.kind === "fillBlank" && exercise.kind === "fillBlank") {
    const tiles = readTiles({ language, tiles: getFillBlankTiles(exercise) });
    return { ...answer, userAnswers: toStored(answer.userAnswers, tiles) };
  }

  if (answer.kind === "matchColumns" && exercise.kind === "matchColumns") {
    const columns = getMatchTiles(exercise);
    const left = readTiles({ language, tiles: columns.left });
    const right = readTiles({ language, tiles: columns.right });

    return {
      ...answer,
      userPairs: answer.userPairs.map((pair) => ({
        left: left.get(pair.left) ?? pair.left,
        right: right.get(pair.right) ?? pair.right,
      })),
    };
  }

  return answer;
}

/**
 * A learner reading the language in another script sends back tile text as they read it. Each
 * echoed tile becomes the tile as stored, within the screen it answers, so grading, attempts and
 * mistakes keep the stored script, and so does an activity's answer. A listening's tiles are in
 * the learner's own language, and options are picked by id, so neither changes.
 */
export function toStoredAnswer({
  answer,
  language,
  step,
}: {
  answer: LessonStepAnswer;
  /** The lesson's `targetLanguage`. */
  language: string | null;
  step: PlayableLibraryStep;
}): LessonStepAnswer {
  if (!language || getReadingScripts(language).length === 0) {
    return answer;
  }

  if (step.kind === "activity") {
    return storedActivityAnswer({ answer, content: step.content, language });
  }

  return "exercise" in step
    ? storedExerciseAnswer({ answer, exercise: step.exercise, language })
    : answer;
}
