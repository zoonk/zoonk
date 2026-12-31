import { type GoalKind } from "@zoonk/db";
import { type ExamTopicFacts } from "./exam-order";
import { type PathItem } from "./path-item";
import { type PlanSettings } from "./plan-state";

/** Few enough that most of a Review still brings back what the plan taught. */
const CHECKS_A_REVIEW = 3;

type TopicItem = Pick<PathItem, "kind" | "skillId" | "status">;

/** The topics whose lessons on the path are all still to do. */
function listUnopenedTopics(items: readonly TopicItem[]): Set<string> {
  const topics = Map.groupBy(
    items.filter((item) => item.kind === "lesson"),
    (item) => item.skillId,
  );

  return new Set(
    [...topics].flatMap(([skillId, own]) =>
      skillId && own.every((item) => item.status === "todo") ? [skillId] : [],
    ),
  );
}

/**
 * The topics worth most of the ones an exam's path puts off as known on too few answers to be sure.
 * Writing isn't asked in a Review, so it's never one of them.
 */
export function listTopicsToCheck({
  exam: { unproven, worth },
  items,
  settings,
}: {
  exam: Pick<ExamTopicFacts, "unproven" | "worth">;
  items: readonly TopicItem[];
  settings: Pick<PlanSettings, "writtenSkillIds">;
}): string[] {
  const unopened = listUnopenedTopics(items);
  const written = new Set(settings.writtenSkillIds);
  const worthOf = (skillId: string) => worth.get(skillId) ?? 0;

  return [...unproven]
    .filter((id) => unopened.has(id) && !written.has(id) && worthOf(id) > 0)
    .toSorted((a, b) => worthOf(b) - worthOf(a))
    .slice(0, CHECKS_A_REVIEW);
}

/** What a Review asks about first: the claims no answer has confirmed, then the topics to check. */
export function listReviewChecks({
  claims,
  settings,
}: {
  claims: readonly string[];
  settings: Pick<PlanSettings, "reviewChecks">;
}): string[] {
  return [...new Set([...claims, ...(settings.reviewChecks ?? [])])];
}

/**
 * The topics an exam's path hasn't reached. A mock and a check ask about them too, and what they
 * missed waits for its lessons: until then a Review would only ask them to fail it again.
 */
export function listUntaughtTopics({
  goal,
  items,
}: {
  goal: { kind: GoalKind };
  items: readonly TopicItem[];
}): Set<string> {
  return goal.kind === "exam" ? listUnopenedTopics(items) : new Set();
}
