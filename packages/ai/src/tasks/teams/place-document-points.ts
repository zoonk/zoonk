import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./place-document-points.prompt.md";
import { findOnPage, findUnsaidNumbers } from "./quoted-words";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";

/**
 * On 41 courses made from the policies `read-document-points` was tried on, with rules taken out (24 Dec 2026), Luna found 36 of the 38 missing
 * rules and called 3 of 1,103 taught ones missing; Haiku 5.5 found 37 and invented 4.
 */
const CHAIN = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order: the words they found come before the verdict. */
const schema = z.object({
  rules: z.array(
    z.object({
      rule: z.int(),
      lesson: z.int().nullable(),
      lessonWords: z.string().nullable(),
      says: z.enum(["same", "different", "nothing"]),
      difference: z.string().nullable(),
    }),
  ),
});
/* oxlint-enable sort-keys */

export type PlacedPoint =
  /** Where it's taught, by its position in `lessons`, and that lesson's own words for it. */
  | { lesson: number; state: "taught"; words: string }
  | { state: "practiced" }
  /** `why` is what a lesson says instead, when one says something else. */
  | { lesson: number | null; state: "missing"; why: string | null };

export type PlaceDocumentPointsParams = TeamsTaskOptions & {
  /** What whoever decides reads. */
  language: string;
  /** With `✓` before a right answer and `✗` before a wrong one. */
  lessons: readonly { text: string; title: string }[];
  /** The conversation the course has, as whoever practices it can meet it. */
  practice?: string | null;
  /** The rules, in the documents' own words. */
  rules: readonly string[];
};

type Placed = z.infer<typeof schema>["rules"][number];

type Course = Pick<PlaceDocumentPointsParams, "lessons" | "practice">;

/** A place that can teach a rule: a lesson, or the practice with no `index`. */
type Place = { index: number | null; text: string };

/** Every place of the course, the one the model points at first: it sometimes gives a lesson's words and another's number. */
function listPlaces({ lessons, placed, practice }: Course & { placed: Placed }): Place[] {
  const pointed = placed.lesson === 0 ? null : (placed.lesson ?? 0) - 1;

  const places: Place[] = [
    ...lessons.map(({ text, title }, index) => ({ index, text: `${title}\n${text}` })),
    ...(practice ? [{ index: null, text: practice }] : []),
  ];

  return places.toSorted(
    (one, other) => Number(other.index === pointed) - Number(one.index === pointed),
  );
}

/** The course shows it as what not to do. */
function isWrongAnswer({ text, words }: { text: string; words: string }): boolean {
  const [start = ""] = words.split("\n");
  return text.split("\n").every((line) => line.startsWith("✗") || !line.includes(start));
}

function findWords({ lessonWords, places }: { lessonWords: string; places: readonly Place[] }) {
  return places.flatMap(({ index, text }) => {
    const words = findOnPage({ page: text, words: lessonWords })?.replace(/^✓\s*/u, "");
    return words && !isWrongAnswer({ text, words }) ? [{ index, words }] : [];
  })[0];
}

/**
 * A rule counts as taught only when code finds the words the model points at, and every number of the rule
 * somewhere in the course. Anything less stays missing, for a person to look at.
 */
function settle({
  params: { lessons, practice, rules },
  placed,
  position,
}: {
  params: PlaceDocumentPointsParams;
  placed: Placed | undefined;
  position: number;
}): PlacedPoint {
  if (!placed) {
    return { lesson: null, state: "missing", why: null };
  }

  const { difference, lesson, lessonWords, says } = placed;
  const index = lesson !== null && lessons[lesson - 1] ? lesson - 1 : null;

  if (says !== "same") {
    const why = difference && toPlainLine(difference);
    return { lesson: index, state: "missing", why: says === "different" && why ? why : null };
  }

  const places = listPlaces({ lessons, placed, practice });
  const found = findWords({ lessonWords: lessonWords ?? "", places });
  const course = places.map(({ text }) => text).join("\n");

  if (!found || findUnsaidNumbers({ lesson: course, rule: rules[position] ?? "" }).length > 0) {
    return { lesson: index, state: "missing", why: null };
  }

  return found.index === null
    ? { state: "practiced" }
    : { lesson: found.index, state: "taught", words: found.words };
}

/** Reads a course backwards: for each rule of its documents, the lesson that teaches it, or that none does. */
export async function placeDocumentPoints(params: PlaceDocumentPointsParams) {
  const { language, lessons, practice, rules, ...options } = params;

  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      LESSONS: lessons
        .map(
          ({ text, title }, index) =>
            `<lesson number="${index + 1}" title="${title}">\n${text}\n</lesson>`,
        )
        .join("\n"),
      ...(practice && { PRACTICE: practice }),
      RULES: rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
    },
    options,
    schema,
    systemPrompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: selectPromptVariants({
        template: promptTemplate,
        variants: { practice: Boolean(practice) },
      }),
    }),
    task: "place-document-points",
  });

  const placed = new Map(output.rules.map((entry) => [entry.rule, entry]));

  return {
    ...run,
    data: {
      points: rules.map((_, position) =>
        settle({ params, placed: placed.get(position + 1), position }),
      ),
    },
  };
}
