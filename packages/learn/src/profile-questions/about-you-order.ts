import { type MemoryFactView } from "@zoonk/core/memory/memory-contract";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { isBiographyQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type SayingView } from "@zoonk/core/profile/sayings/saying-contract";
import { type ProfileQuestion } from "./profile-draft";

type AboutYouGroup = {
  id: "day" | "fun" | "learn" | "more";
  /** The remembered notes listed under the group's questions. */
  notes: MemoryFactView["category"][];
  questions: ProfileQuestion[];
};

/** About you's questions and notes, grouped and ordered as its list shows them. */
export const ABOUT_YOU_GROUPS: AboutYouGroup[] = [
  { id: "learn", notes: ["preferences", "learning"], questions: ["addressForm", "conditions"] },
  { id: "day", notes: ["background", "routine"], questions: ["work", "studies", "tools"] },
  { id: "fun", notes: [], questions: ["watch", "listen", "play", "read", "activities"] },
  { id: "more", notes: ["goals", "context"], questions: [] },
];

function findListedQuestions(view: ProfileQuestionsView) {
  return ABOUT_YOU_GROUPS.flatMap((group) => group.questions).flatMap(
    (id) => view.questions.find((question) => question.id === id) ?? [],
  );
}

/**
 * The question a wide screen opens beside the list before the learner picks one: the first they
 * can still answer, else the first they can change. Conditions and how we address them come last,
 * since others may see the screen, and with memory off only those can change.
 */
export function firstOpenAboutYouQuestion(view: ProfileQuestionsView) {
  const listed = findListedQuestions(view);
  const biography = listed.filter((question) => isBiographyQuestion(question.id));
  const needs = listed.filter((question) => !isBiographyQuestion(question.id));
  const open = view.memoryEnabled ? [...biography, ...needs] : needs;

  return open.find((question) => question.status === null) ?? open[0] ?? null;
}

/** How many of the listed questions have an answer, what helps them learn included. */
export function countAboutYouAnswers({
  sayings,
  view,
}: {
  sayings: readonly SayingView[];
  view: ProfileQuestionsView;
}): { answered: number; total: number } {
  const listed = findListedQuestions(view);
  const answered = listed.filter((question) => question.status === "answered").length;

  return { answered: answered + (sayings.length > 0 ? 1 : 0), total: listed.length + 1 };
}

/** The facts no question's row already shows: an answer is remembered too, and it's listed once. */
export function findAboutYouNotes({
  facts,
  view,
}: {
  facts: MemoryFactView[];
  view: ProfileQuestionsView;
}): MemoryFactView[] {
  return facts.filter(({ source }) => {
    const question =
      source?.kind === "profile" && view.questions.find((item) => item.id === source.id);

    if (!question) {
      return true;
    }

    const { picks, studies, text } = question.saved;
    return picks.length === 0 && studies.length === 0 && text === "";
  });
}
