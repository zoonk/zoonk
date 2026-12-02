import { type SavedPlan } from "../../../learner/facts/saved-plan";

export function countRemainingMocks({
  excludedIds,
  firstExamDay,
  includesMockExams,
  plan,
  today,
}: {
  excludedIds: ReadonlySet<string | null | undefined>;
  firstExamDay: Date | undefined;
  includesMockExams: boolean;
  plan: SavedPlan | null;
  today: Date;
}) {
  if (!plan || !includesMockExams) {
    return null;
  }

  return plan.items.filter(
    ({ id, kind, scheduledFor, status }) =>
      kind === "mock" &&
      status === "todo" &&
      !excludedIds.has(id) &&
      (scheduledFor === null ||
        (scheduledFor >= today && (!firstExamDay || scheduledFor < firstExamDay))),
  ).length;
}
