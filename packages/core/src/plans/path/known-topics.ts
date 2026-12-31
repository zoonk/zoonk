import { type GoalKind } from "@zoonk/db";
import { interleave } from "@zoonk/utils/interleave";
import { type ExamTopicFacts } from "./exam-order";
import { getSkillArea } from "./graph-areas";
import { type PathItem } from "./path-item";
import { type PlanGraph, type PlanSettings } from "./plan-state";

/** Few enough that most of a Review still brings back what the plan taught. */
const CHECKS_A_REVIEW = 3;

type TopicItem = Pick<PathItem, "kind" | "skillId" | "status">;

function groupLessons(items: readonly TopicItem[]) {
  return Map.groupBy(
    items.filter((item) => item.kind === "lesson"),
    (item) => item.skillId,
  );
}

/** The topics whose lessons on the path are all still to do. */
function listUnopenedTopics(items: readonly TopicItem[]): Set<string> {
  return new Set(
    [...groupLessons(items)].flatMap(([skillId, own]) =>
      skillId && own.every((item) => item.status === "todo") ? [skillId] : [],
    ),
  );
}

/**
 * The topics worth most of the ones an exam's learner may know already, one of each subject before
 * a second. Writing isn't asked in a Review, so it's never one of them.
 */
function listTopicsToCheck({
  exam: { unproven, worth },
  graph,
  items,
  settings,
}: {
  exam: Pick<ExamTopicFacts, "unproven" | "worth">;
  graph: PlanGraph;
  items: readonly TopicItem[];
  settings: Pick<PlanSettings, "writtenSkillIds">;
}): string[] {
  const unopened = listUnopenedTopics(items);
  const written = new Set(settings.writtenSkillIds);
  const worthOf = (skillId: string) => worth.get(skillId) ?? 0;

  const mayKnow = graph.skills
    .filter(({ skillId: id }) => unproven.has(id) && unopened.has(id) && !written.has(id))
    .filter(({ skillId }) => worthOf(skillId) > 0)
    .toSorted((a, b) => worthOf(b.skillId) - worthOf(a.skillId));

  return interleave([...Map.groupBy(mayKnow, (skill) => getSkillArea(skill)).values()])
    .slice(0, CHECKS_A_REVIEW)
    .map(({ skillId }) => skillId);
}

/** The proven topics with lessons left, which their learner is offered to skip. */
function listTopicsToSkip({
  exam: { proven },
  items,
}: {
  exam: Pick<ExamTopicFacts, "proven">;
  items: readonly TopicItem[];
}): string[] {
  return [...groupLessons(items)].flatMap(([skillId, own]) =>
    skillId && proven.has(skillId) && own.some((item) => item.status === "todo") ? [skillId] : [],
  );
}

/** What an exam's plan keeps about its topics for its screens and Reviews, absent rather than empty. */
export function toTopicSettings(input: {
  exam: ExamTopicFacts;
  graph: PlanGraph;
  items: readonly TopicItem[];
  settings: Pick<PlanSettings, "writtenSkillIds">;
}): Pick<PlanSettings, "askedOften" | "knownTopics" | "reviewChecks"> {
  const { askedOften } = input.exam;
  const knownTopics = listTopicsToSkip(input);
  const reviewChecks = listTopicsToCheck(input);

  return {
    ...(askedOften.length > 0 && { askedOften: [...askedOften] }),
    ...(knownTopics.length > 0 && { knownTopics }),
    ...(reviewChecks.length > 0 && { reviewChecks }),
  };
}

/**
 * What a Review asks about first: the claims no answer has confirmed, then the topics to check that
 * no lesson has opened since the plan listed them.
 */
export function listReviewChecks({
  claims,
  items,
  settings,
}: {
  claims: readonly string[];
  items: readonly TopicItem[];
  settings: Pick<PlanSettings, "reviewChecks">;
}): string[] {
  const unopened = listUnopenedTopics(items);
  const checks = (settings.reviewChecks ?? []).filter((id) => unopened.has(id));

  return [...new Set([...claims, ...checks])];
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
