import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./place-document-points.prompt.md";
import { findOnPage, findUnsaidNumbers } from "./quoted-words";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";

/** Not measured on its own cases yet: see `read-document-points`. */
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
  lessons: readonly { text: string; title: string }[];
  /** The conversation the course has, as whoever practices it can meet it. */
  practice?: string | null;
  /** The rules, in the documents' own words. */
  rules: readonly string[];
};

type Placed = z.infer<typeof schema>["rules"][number];

/** The words the model points at: a lesson's, or the practice's with no `index`. */
function findPlace({
  lessons,
  placed,
  practice,
}: Pick<PlaceDocumentPointsParams, "lessons" | "practice"> & { placed: Placed | undefined }): {
  index: number | null;
  text: string | null;
} {
  const number = placed?.lesson ?? null;

  if (number === 0) {
    return { index: null, text: practice ?? null };
  }

  const index = number === null ? -1 : number - 1;
  const lesson = lessons[index];
  return lesson ? { index, text: `${lesson.title}\n${lesson.text}` } : { index: null, text: null };
}

/**
 * A rule counts as taught only when code finds the lesson's words the model points at, and every number of the
 * rule in that lesson. Anything less stays missing, for a person to look at.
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
  const { index, text } = findPlace({ lessons, placed, practice });
  const missing = { lesson: index, state: "missing" as const, why: null };

  if (!placed || !text) {
    return missing;
  }

  if (placed.says !== "same") {
    const why = placed.difference && toPlainLine(placed.difference);
    return { ...missing, why: placed.says === "different" && why ? why : null };
  }

  const words = findOnPage({ page: text, words: placed.lessonWords ?? "" });

  if (
    words === null ||
    findUnsaidNumbers({ lesson: text, rule: rules[position] ?? "" }).length > 0
  ) {
    return missing;
  }

  return index === null ? { state: "practiced" } : { lesson: index, state: "taught", words };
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
