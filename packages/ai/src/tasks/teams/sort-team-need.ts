import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";
import promptTemplate from "./sort-team-need.prompt.md";

/** Somebody waits for it with a finger on the button. Flash Lite answers the closest measured job in about a second. */
const CHAIN = ["google/gemini-3.5-flash-lite", "openai/gpt-6-luna"] as const;

const MAX_CHAPTERS = 2;
const TITLE_LENGTH = 40;

const schema = z.object({
  chapters: z.array(z.int()),
  language: z.enum(SUPPORTED_LOCALES).nullable(),
  law: z.int().nullable(),
  title: aimForCharacters(z.string(), TITLE_LENGTH),
  way: z.enum(["law", "language", "conversation", "library", "own", "talk"]),
});

export type SortedNeed = {
  /** Positions in `chapters`, in the order they're taken. */
  chapters: number[];
  /** The one to learn, when that's what they need. */
  language: SupportedLocale | null;
  /** Its position in `laws`. */
  law: number | null;
  title: string;
  /**
   * `talk`: a checklist or a word with the team would do more than a course. Whoever asked can still have one.
   */
  way: "conversation" | "language" | "law" | "library" | "own" | "talk";
};

export type SortTeamNeedParams = TeamsTaskOptions & {
  /** What Zoonk's library has on it, each with its course and its lessons. */
  chapters: readonly { course: string; lessons: readonly string[]; title: string }[];
  language: string;
  /** What laws ask of this company, by the names of their trainings. */
  laws: readonly string[];
  need: string;
};

function formatChapters(chapters: SortTeamNeedParams["chapters"]): string {
  return chapters
    .map(
      ({ course, lessons, title }, index) =>
        `${index + 1}. ${title} (from ${course}): ${lessons.join("; ")}`,
    )
    .join("\n");
}

/** Which of our ways fits what somebody typed. It only suggests: they see it, and the other ways, before anything. */
export async function sortTeamNeed({
  chapters,
  language,
  laws,
  need,
  ...options
}: SortTeamNeedParams) {
  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      ...(chapters.length > 0 && { CHAPTERS: formatChapters(chapters) }),
      ...(laws.length > 0 && { LAWS: laws.map((law, index) => `${index + 1}. ${law}`).join("\n") }),
      NEED: need,
    },
    options,
    schema,
    systemPrompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: selectPromptVariants({
        template: promptTemplate,
        variants: { chapters: chapters.length > 0, laws: laws.length > 0 },
      }),
    }),
    task: "sort-team-need",
  });

  const picked = [...new Set(output.chapters.map((number) => number - 1))]
    .filter((index) => chapters[index] !== undefined)
    .slice(0, MAX_CHAPTERS);

  const law = output.law !== null && laws[output.law - 1] !== undefined ? output.law - 1 : null;

  const isPossible = {
    conversation: true,
    language: output.language !== null,
    law: law !== null,
    library: picked.length > 0,
    own: true,
    talk: true,
  }[output.way];

  const data: SortedNeed = {
    chapters: picked,
    language: output.language,
    law,
    title: toPlainLine(output.title) || need,
    way: isPossible ? output.way : "own",
  };

  return { ...run, data };
}
