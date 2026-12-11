import "server-only";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type CourseCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";

/**
 * The goal box's example on a subject's page, about that subject, so a page of law courses never
 * suggests physics. The subjects the site's own examples already cover use them.
 */
export async function getSubjectGoal(category: CourseCategory): Promise<string> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  const examples: Record<CourseCategory, string> = {
    arts: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "learn to draw people",
    }),
    business: goals["grow-your-business"],
    communication: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "speak with confidence in meetings",
    }),
    culture: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand the world's religions",
    }),
    economics: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand why prices go up",
    }),
    engineering: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand how bridges stay up",
    }),
    exams: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "get ready for my entrance exam",
    }),
    geography: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand how climate zones work",
    }),
    health: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand nutrition labels",
    }),
    history: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand the Cold War",
    }),
    languages: goals["language-learning"],
    law: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand how contracts work",
    }),
    math: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "get better at algebra",
    }),
    science: goals["learn-anything"],
    society: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "understand how elections work",
    }),
    tech: t({
      description:
        "An example of what a visitor could type after “I want to” in the goal box on a page of courses about one subject. Write it the way a learner of that subject would say it.",
      message: "learn to code in Python",
    }),
  };

  return examples[category];
}
