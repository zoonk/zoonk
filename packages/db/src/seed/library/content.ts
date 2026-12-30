import { type CourseLevel } from "../../index";
import { type Localized } from "../_utils/localize";
import { type SeedCover, type SeedLesson, type SeedSkill, type SeedStep } from "./types";

type SkillText = Pick<SeedSkill, "description" | "example" | "name" | "useCase">;

export function skill(
  key: string,
  level: CourseLevel | null,
  text: SkillText,
  graph: Pick<SeedSkill, "hard" | "prerequisites"> = {},
): SeedSkill {
  return { ...graph, ...text, key, level };
}

export function outlineLesson(
  key: string,
  text: { title: Localized; description: Localized },
  skills: readonly string[],
  minutes = 4,
): SeedLesson {
  return { description: text.description, key, minutes, skills, title: text.title };
}

export function cover(picture: string, line: Localized, setTitle: Localized): SeedCover {
  return { line, picture, setTitle };
}

export function option(id: string, text: Localized, reason: Localized, isCorrect = false) {
  return { id, isCorrect, reason, text };
}

export function guess(id: string, text: Localized, isCorrect = false) {
  return { id, isCorrect, text };
}

export function bankOption(
  text: Localized,
  reason: Localized,
  misconception: Localized | null = null,
) {
  return { isCorrect: misconception === null, misconception, reason, text };
}

export function withPractice(
  lesson: SeedLesson,
  {
    activity,
    answer,
    correction,
    distractor,
    example,
    question,
    reason,
    takeaway,
  }: {
    activity?: SeedStep;
    answer: Localized;
    correction: Localized;
    distractor: Localized;
    example: Localized;
    question: Localized;
    reason: Localized;
    takeaway: Localized;
  },
): SeedLesson {
  return {
    ...lesson,
    steps: [
      { content: { text: example }, kind: "explanation" },
      ...(activity ? [activity] : []),
      {
        content: {
          basis: null,
          options: [option("a", answer, reason, true), option("b", distractor, correction)],
          question,
        },
        kind: "check",
      },
      { content: { ideas: [{ text: takeaway }] }, kind: "summary" },
    ],
  };
}
