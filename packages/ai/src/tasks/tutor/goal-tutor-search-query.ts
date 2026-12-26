import "server-only";
import { collectJsonStrings } from "@zoonk/utils/json";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type PlanScopeContext } from "../lessons/lesson-question-context";
import { collectPublicText } from "./goal-tutor-search-public-text";
import { findPersonalWords } from "./goal-tutor-search-words";

export type GoalTutorSearchSources = {
  contextSnapshot: PlanScopeContext;
  earlierMessages: readonly string[];
  learnerMemory?: readonly string[];
  /** The names the learner goes by (account, username, email, buddy): never go out. */
  learnerNames?: readonly string[];
  message: string;
};

const MAX_QUERIES = 3;

/** Parallel's limit for one query. */
const MAX_QUERY_LENGTH = 200;

/** A phone, an ID or an account, however it's written; a ruling or a year is shorter. */
const LONG_NUMBER_DIGITS = 7;

const LAW_NUMBER = /^\(?(?:\d{1,5}|\d{1,3}(?:\.\d{3})+)\/(?:19|20)\d{2}\D*$/u;

const RUN = /[\p{L}\p{N}]+/gu;
const FORMAT_CHARACTERS = /\p{Cf}/gu;
const WHITESPACE = /\s+/u;
const HAS_LETTER = /\p{L}/u;

/** Two letters of a script written with no space between a first name, a last name and what follows. */
const JOINED_PAIR =
  /(?=(?<pair>[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2}))/gu;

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
  return normalize(text).match(RUN) ?? [];
}

function toJoinedPairs(name: string): string[] {
  return [...name.matchAll(JOINED_PAIR)].map((match) => match.groups?.pair ?? "");
}

function holdsName({ name, run }: { name: string; run: string }): boolean {
  return run === name || toJoinedPairs(name).some((pair) => run.includes(pair));
}

function holdsLongNumber(word: string): boolean {
  const plain = normalize(word);
  return plain.replaceAll(/\D/gu, "").length >= LONG_NUMBER_DIGITS && !LAW_NUMBER.test(plain);
}

function cutAtWord(query: string): string {
  if (query.length <= MAX_QUERY_LENGTH) {
    return query;
  }

  const cut = query.slice(0, MAX_QUERY_LENGTH + 1);
  const end = cut.lastIndexOf(" ");

  return end === -1 ? "" : cut.slice(0, end);
}

/** What the model that writes the queries reads and not every learner sees. */
function collectPrivateText(contextSnapshot: PlanScopeContext): string[] {
  const publicTexts = new Set(collectPublicText(contextSnapshot));
  return collectJsonStrings(contextSnapshot).filter((text) => !publicTexts.has(text));
}

/**
 * A word of the model's query goes out when a separate check finds it isn't personal, or, when
 * nobody decides in time, when the public text has it. The names on the learner's account, an email
 * and a long number never do, whatever the check says.
 */
export async function buildSearchQueries({
  analytics,
  contextSnapshot,
  earlierMessages,
  learnerMemory = [],
  learnerNames = [],
  message,
  queries,
}: GoalTutorSearchSources & {
  analytics?: AiGenerationContext;
  queries: readonly string[];
}): Promise<string[]> {
  const publicRuns = new Set(collectPublicText(contextSnapshot).flatMap((text) => toRuns(text)));
  const names = learnerNames.flatMap((name) => toRuns(name));

  const isPublic = (word: string) => toRuns(word).every((run) => publicRuns.has(run));

  const isNeverSent = (word: string) =>
    word.includes("@") ||
    holdsLongNumber(word) ||
    toRuns(word).some((run) => names.some((name) => holdsName({ name, run })));

  const proposed = queries.slice(0, MAX_QUERIES).map((query) =>
    cutAtWord(query.trim())
      .split(WHITESPACE)
      .filter((word) => !isNeverSent(word)),
  );

  const words = uniqueBy(proposed.flat(), (word) => word);

  const personal = await findPersonalWords({
    analytics,
    context: collectPrivateText(contextSnapshot),
    earlierMessages,
    memory: learnerMemory,
    message,
    searches: proposed.map((query) => query.join(" ")),
    undecided: words.filter((word) => !isPublic(word)),
    words,
  });

  const built = proposed.map((query) => query.filter((word) => !personal.has(word)).join(" "));

  return uniqueBy(
    built.filter((query) => HAS_LETTER.test(query)),
    (query) => normalize(query),
  );
}
