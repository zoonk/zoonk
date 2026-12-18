import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { isBiographyQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type ProfileQuestion } from "./profile-draft";

/** About you's questions, grouped and ordered as its list shows them. */
export const ABOUT_YOU_GROUPS = [
  { id: "day", questions: ["work", "studies", "tools"] },
  { id: "fun", questions: ["watch", "listen", "play", "read", "activities"] },
  // How they learn best has its own page, where the learner's sentences live.
  { id: "learn", questions: ["addressForm", "conditions"] },
] as const satisfies { id: string; questions: ProfileQuestion[] }[];

/**
 * The question a wide screen opens beside the list before the learner picks one: the first down
 * the list they can still answer, else the first they can change. With memory off only how they
 * learn can change.
 */
export function firstOpenAboutYouQuestion(view: ProfileQuestionsView) {
  const open = ABOUT_YOU_GROUPS.flatMap((group) => group.questions)
    .filter((id) => view.memoryEnabled || !isBiographyQuestion(id))
    .flatMap((id) => view.questions.find((question) => question.id === id) ?? []);

  return open.find((question) => question.status === null) ?? open[0] ?? null;
}

/** How many of the listed questions have an answer, out of how many are listed. */
export function countAboutYouAnswers(view: ProfileQuestionsView): {
  answered: number;
  total: number;
} {
  const listed = ABOUT_YOU_GROUPS.flatMap((group) => group.questions).flatMap(
    (id) => view.questions.find((question) => question.id === id) ?? [],
  );

  return {
    answered: listed.filter((question) => question.status === "answered").length,
    total: listed.length,
  };
}
