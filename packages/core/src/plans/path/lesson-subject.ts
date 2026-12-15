import { type SavedItemFacts, readSelectedItemFacts } from "../_utils/selected-item-contract";
import { getSkillArea } from "./graph-areas";
import { LEARN_KINDS } from "./plan-item-rules";
import { type ExistingPlanItem } from "./plan-items";
import { type PlanGraph } from "./plan-state";

export type LessonSubject = NonNullable<SavedItemFacts["subject"]>;

export function subjectsBySkill(graph: PlanGraph) {
  return new Map(
    graph.skills.map((skill) => [
      skill.skillId,
      { area: getSkillArea({ graph, skill }), extra: skill.extra ?? false },
    ]),
  );
}

export function withLessonSubjects<
  Item extends Pick<ExistingPlanItem, "facts" | "skillId" | "kind">,
>(items: readonly Item[], graph: PlanGraph): Item[] {
  const subjects = subjectsBySkill(graph);

  return items.map((item) => {
    if (!LEARN_KINDS.has(item.kind) || !item.skillId) {
      return item;
    }

    const subject = subjects.get(item.skillId);
    const facts = readSelectedItemFacts(item.facts);
    return !subject || facts?.subject ? item : { ...item, facts: { ...facts, subject } };
  });
}
