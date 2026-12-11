import "server-only";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type CourseCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";

/**
 * The goal box's example on a subject's page, about that subject, so a page of law courses never
 * suggests learning Spanish. A subject the Solutions pages' own per-language examples already cover
 * uses that example; exams write their own, since that one names a month.
 */
export async function getSubjectGoal(category: CourseCategory): Promise<string> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  const examples: Record<CourseCategory, string> = {
    arts: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "learn to draw people",
    }),
    business: goals["grow-your-business"],
    communication: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "speak with confidence in meetings",
    }),
    culture: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand the world's religions",
    }),
    economics: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand why prices go up",
    }),
    engineering: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand how bridges stay up",
    }),
    exams: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "get ready for my entrance exam",
    }),
    geography: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand how climate zones work",
    }),
    health: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand nutrition labels",
    }),
    history: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand the Cold War",
    }),
    languages: goals["language-learning"],
    law: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand how contracts work",
    }),
    math: goals["school-and-college"],
    science: goals["learn-anything"],
    society: t({
      description:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation.",
      message: "understand how elections work",
    }),
    tech: goals["career-change"],
  };

  return examples[category];
}
