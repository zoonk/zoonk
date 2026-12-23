/** The plan's page that lists a written answer: the plan's pages show one goal at a time. */
export function getAnswersHref({
  currentGoalId,
  goalId,
  writing,
}: {
  currentGoalId: string | null;
  goalId: string | null;
  writing: { taskKey: string };
}) {
  return goalId !== null && goalId === currentGoalId
    ? (`/plan/${encodeURIComponent(writing.taskKey)}` as const)
    : null;
}
