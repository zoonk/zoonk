import "server-only";
import { type PlanOperation } from "../plan-contract";
import { getAreaStarts } from "../planner/focus-gain";
import { findFocusMinutes } from "../planner/focus-minutes";
import { getFocusTargets } from "../planner/focus-targets";
import { type AreaStart, type EffectItem } from "../planner/plan-effect";
import { type UnchangedPlan } from "./apply-plan-change";
import { type ComputePlanRequest, type ComputedPlan, computePlan } from "./replan";
import { type getChangeFocus } from "./steered-areas";

function listFocusedSkillIds({
  computed,
  operations,
}: {
  computed: ComputedPlan;
  operations: readonly PlanOperation[];
}): Set<string> {
  const { graph, settings } = computed.state;

  const areas = operations.flatMap((operation) =>
    operation.kind === "focusAreas" ? operation.areas : [],
  );

  return new Set(
    getFocusTargets({ areas, graph, settings }).flatMap((target) => [...target.skillIds]),
  );
}

function countFocusLessons({
  computed,
  focused,
}: {
  computed: ComputedPlan;
  focused: ReadonlySet<string>;
}) {
  return computed.built.items.filter(
    (item) => item.kind === "lesson" && item.status === "todo" && focused.has(item.skillId ?? ""),
  ).length;
}

/**
 * Plans the change. A focus keeps the phase ends the learner sees, but an earlier phase's end holds
 * the time a later focused area needs once its own lessons are cut: those ends move (R6 lets a
 * learner's change move them) when that brings more of the focus in, and the card says where they
 * go.
 */
export async function computeFocusedPlan({
  operations,
  request,
}: {
  operations: readonly PlanOperation[];
  request: ComputePlanRequest;
}): Promise<ComputedPlan> {
  const computed = await computePlan(request);
  const kept = computed.keptPhaseEnds;
  const focused = listFocusedSkillIds({ computed, operations });
  const cut = computed.built.droppedSkillIds.filter((skillId) => focused.has(skillId));

  if (!kept?.size || cut.length === 0) {
    return computed;
  }

  const phases = new Map(computed.state.graph.skills.map((skill) => [skill.skillId, skill.phase]));
  const last = Math.max(...cut.map((skillId) => phases.get(skillId) ?? 0));
  const released = new Set([...kept.keys()].filter((phase) => phase < last));

  if (released.size === 0) {
    return computed;
  }

  const moved = await computePlan({ ...request, releasedPhases: released });

  return countFocusLessons({ computed: moved, focused }) > countFocusLessons({ computed, focused })
    ? moved
    : computed;
}

/** A focused area with nothing to do after the change is out for time when its lessons were cut. */
export function getFocusStarts({
  computed,
  focus,
  shown,
}: {
  computed: ComputedPlan;
  focus: ReturnType<typeof getChangeFocus>;
  shown: readonly EffectItem[];
}): AreaStart[] {
  const cut = new Set(computed.built.droppedSkillIds.flatMap((id) => focus.areaOf(id) ?? []));

  return getAreaStarts({ ...focus, after: computed.built.items, before: shown }).map((start) =>
    start.after === null && cut.has(start.area) ? { ...start, leftOut: true } : start,
  );
}

/**
 * Plans the goal at more daily times when more of the focus can't fit, so it runs only for the
 * learner's POST that asked for the focus.
 */
export function explainUnchangedFocus({
  areas,
  computed,
}: {
  areas: readonly string[];
  computed: ComputedPlan;
}): UnchangedPlan {
  const { goal, graph, settings } = computed.state;
  const dropped = new Set(computed.built.droppedSkillIds);
  const targets = getFocusTargets({ areas, graph, settings });

  if (targets.every((target) => [...target.skillIds].every((id) => !dropped.has(id)))) {
    return { reason: "alreadyIn", status: "unchanged" };
  }

  const minutes = findFocusMinutes({
    builtAt: computed.feasibility.builtAt,
    dailyMinutes: goal.dailyMinutes,
    targets,
  });

  return { ...(minutes !== null && { minutes }), reason: "cantMove", status: "unchanged" };
}
