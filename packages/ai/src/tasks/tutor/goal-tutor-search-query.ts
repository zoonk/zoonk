import "server-only";
import { collectJsonStrings } from "@zoonk/utils/json";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type PlanScopeContext } from "../lessons/lesson-question-context";
import { collectPublicText } from "./goal-tutor-search-public-text";
import { findPersonalWords } from "./goal-tutor-search-words";

export type GoalTutorSearchSources = {
  contextSnapshot: PlanScopeContext;
  /** What the learner wrote before in this conversation. */
  earlierMessages: readonly string[];
  learnerMemory?: readonly string[];
  /** The names the learner goes by (account, username, email, buddy): never go out. */
  learnerNames?: readonly string[];
  message: string;
};

const MAX_QUERIES = 3;

/** Parallel's limit for one query. */
const MAX_QUERY_LENGTH = 200;

/** A phone, an ID or an account; a law, a ruling or a year is shorter. */
const LONG_NUMBER_DIGITS = 7;

const SHARED_LETTERS = 4;
const SHORTEST_PART = 3;

const RUN = /[\p{L}\p{N}]+/gu;
const THOUSANDS = /\b\d{1,3}(?:[.,]\d{3})+\b/gu;
const FORMAT_CHARACTERS = /\p{Cf}/gu;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const WHITESPACE = /\s+/u;
const STARTS_WITH_LETTER = /^\p{L}/u;
const PLAIN_NUMBER = /^\d+$/u;

/** Scripts written with no space between words, or with particles joined to them. */
const JOINED_SCRIPT_PAIR =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2}$/u;

/** Case, accents, width and the Turkish dotless i never make another word. */
function normalize(text: string): string {
  return text
    .replaceAll(FORMAT_CHARACTERS, "")
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .normalize("NFC")
    .replaceAll("ı", "i");
}

function toRuns(text: string): string[] {
  const plain = text.replaceAll(THOUSANDS, (number) => number.replaceAll(/[.,]/gu, ""));
  return normalize(plain).match(RUN) ?? [];
}

function sharesJoinedPair(run: string, other: string): boolean {
  return Array.from({ length: Math.max(0, run.length - 1) }, (_, index) =>
    run.slice(index, index + 2),
  ).some((pair) => JOINED_SCRIPT_PAIR.test(pair) && other.includes(pair));
}

function isInside(run: string, other: string): boolean {
  return run.length >= SHORTEST_PART && other.includes(run);
}

function sharesStart(run: string, other: string): boolean {
  return (
    STARTS_WITH_LETTER.test(run) &&
    run.length >= SHARED_LETTERS &&
    other.startsWith(run.slice(0, SHARED_LETTERS))
  );
}

/** The same word, an inflection of it, a part of it or a compound with it. */
function isRelated(run: string, other: string): boolean {
  return (
    run === other ||
    isInside(run, other) ||
    isInside(other, run) ||
    sharesStart(run, other) ||
    sharesJoinedPair(run, other)
  );
}

type LearnerRuns = { names: string[]; public: ReadonlySet<string>; written: string[] };

function collectLearnerRuns({
  contextSnapshot,
  earlierMessages,
  learnerMemory = [],
  learnerNames = [],
  message,
}: GoalTutorSearchSources): LearnerRuns {
  const texts = [
    message,
    ...earlierMessages,
    ...learnerMemory,
    ...collectJsonStrings(contextSnapshot),
  ];

  const emails = texts.flatMap((text) =>
    text.split(WHITESPACE).filter((word) => word.includes("@")),
  );

  return {
    names: [...learnerNames, ...emails].flatMap((name) => toRuns(name)),
    public: new Set(collectPublicText(contextSnapshot).flatMap((text) => toRuns(text))),
    written: uniqueBy(
      [...texts, ...learnerNames].flatMap((text) => toRuns(text)),
      (run) => run,
    ),
  };
}

type WordOrigin = "account" | "learner" | "model";

function getRunOrigin({ learner, run }: { learner: LearnerRuns; run: string }): WordOrigin {
  if (learner.public.has(run)) {
    return "model";
  }

  const written = learner.written.some((other) => isRelated(run, other));

  if (!written) {
    return "model";
  }

  const longNumber = PLAIN_NUMBER.test(run) && run.length >= LONG_NUMBER_DIGITS;
  const named = learner.names.some((name) => run === name || sharesJoinedPair(run, name));

  return longNumber || named ? "account" : "learner";
}

function getWordOrigin({ learner, word }: { learner: LearnerRuns; word: string }): WordOrigin {
  const origins = new Set(toRuns(word).map((run) => getRunOrigin({ learner, run })));

  if (origins.has("account")) {
    return "account";
  }

  return origins.has("learner") ? "learner" : "model";
}

function cutAtWord(query: string): string {
  if (query.length <= MAX_QUERY_LENGTH) {
    return query;
  }

  const cut = query.slice(0, MAX_QUERY_LENGTH + 1);
  const end = cut.lastIndexOf(" ");

  return end === -1 ? "" : cut.slice(0, end);
}

function toChecked(word: string): string {
  return word.replaceAll(EDGE_PUNCTUATION, "");
}

function hasWords(query: string): boolean {
  return toRuns(query).some((run) => STARTS_WITH_LETTER.test(run));
}

/**
 * A word the learner never wrote comes from what the model knows of the subject, so it goes out.
 * One they wrote, or one like it, goes out when the public text has it or a separate check finds
 * it isn't personal. The names on their account, their email and a long number never do.
 */
export async function buildSearchQueries({
  analytics,
  queries,
  ...sources
}: GoalTutorSearchSources & {
  analytics?: AiGenerationContext;
  queries: readonly string[];
}): Promise<string[]> {
  const learner = collectLearnerRuns(sources);
  const proposed = queries.map((query) => cutAtWord(query.trim()).split(WHITESPACE));

  const origins = new Map(
    proposed.flat().map((word) => [word, getWordOrigin({ learner, word })] as const),
  );

  const written = [...origins].filter(([, origin]) => origin === "learner");
  const { goal } = sources.contextSnapshot;

  const personal = await findPersonalWords({
    analytics,
    earlierMessages: sources.earlierMessages,
    goal: [goal.title, goal.target, goal.cutoff?.target].filter(Boolean).join("\n"),
    memory: sources.learnerMemory ?? [],
    message: sources.message,
    words: uniqueBy(
      written.map(([word]) => toChecked(word)),
      (word) => word,
    ),
  });

  const goesOut = (word: string) =>
    origins.get(word) === "model" ||
    (origins.get(word) === "learner" && !personal.has(toChecked(word)));

  const built = proposed.map((words) => words.filter((word) => goesOut(word)).join(" "));

  return uniqueBy(
    built.filter((query) => hasWords(query)),
    (query) => normalize(query),
  ).slice(0, MAX_QUERIES);
}
