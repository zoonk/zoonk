import {
  type ItemScopeContext,
  type LessonQuestionContextSnapshot,
  type PlanScopeContext,
  type SubjectScopeContext,
  type TutorScreenContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";

function isStandaloneScreen(
  screen: TutorScreenContext | undefined,
): screen is Exclude<TutorScreenContext, ItemScopeContext | SubjectScopeContext> {
  return screen !== undefined && screen.scope.kind !== "item" && screen.scope.kind !== "subject";
}

function isGoalSnapshot(snapshot: LessonQuestionContextSnapshot): snapshot is PlanScopeContext {
  return snapshot.scope.kind === "plan";
}

export function getLessonScreen(snapshot: LessonQuestionContextSnapshot) {
  const screen = isGoalSnapshot(snapshot) ? snapshot.screen : snapshot;

  if (!isStandaloneScreen(screen)) {
    throw new Error("A shared answer needs the lesson screen it's about");
  }

  return screen;
}
