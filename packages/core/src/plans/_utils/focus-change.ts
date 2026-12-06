import "server-only";
import { type PlanOperation } from "../plan-contract";
import { getAreaStarts } from "../planner/focus-gain";
import { type FocusRemedy, findFocusRemedy } from "../planner/focus-remedy";
import { type FocusTarget, getFocusTargets } from "../planner/focus-targets";
import { listPhaseEndMoves } from "../planner/phase-dates-move";
import { fromIsoDate } from "../planner/plan-calendar";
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

/** Minutes, not rows: a stand-in is one row whatever share of its lessons fits. */
function sumFocusMinutes({
  computed,
  focused,
}: {
  computed: ComputedPlan;
  focused: ReadonlySet<string>;
}): number {
  return computed.built.items.reduce(
    (total, item) =>
      item.kind === "lesson" && item.status === "todo" && focused.has(item.skillId ?? "")
        ? total + item.minutes
        : total,
    0,
  );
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

  if (sumFocusMinutes({ computed: moved, focused }) <= sumFocusMinutes({ computed, focused })) {
    return computed;
  }

  // The run's own effect compares only the ends it kept, so the released ones are compared here.
  const phaseEnds = listPhaseEndMoves({ after: moved.built.phases, shown: request.context.phases });
  return phaseEnds.length > 0 ? { ...moved, effect: { ...moved.effect, phaseEnds } } : moved;
}

/** Plans the goal at other daily times and dates, so only a learner's POST may ask. */
function findRemedy({
  computed,
  targets,
}: {
  computed: ComputedPlan;
  targets: readonly FocusTarget[];
}): FocusRemedy | null {
  const { feasibility, state } = computed;

  return findFocusRemedy({
    builtAt: feasibility.builtAt,
    builtBy: feasibility.builtBy,
    dailyMinutes: state.goal.dailyMinutes,
    end: feasibility.fullCourseEndDate,
    targetDate: state.goal.targetDate ? fromIsoDate(state.goal.targetDate) : null,
    targets,
  });
}

/**
 * A focused area with nothing to do after the change is out for time when its lessons were cut,
 * and the card says what would bring it in.
 */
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

  return getAreaStarts({ ...focus, after: computed.built.items, before: shown }).map((start) => {
    if (start.after !== null || !cut.has(start.area)) {
      return start;
    }

    // A start is named for its target, a subject's name when the learner named one, not its area.
    const targets = focus.targets.filter((target) => target.name === start.area);
    return { ...start, leftOut: true, ...findRemedy({ computed, targets }) };
  });
}

/** Says what would fit more of the focused areas the plan cuts, when the focus moved nothing. */
export function explainUnchangedFocus({
  areas,
  computed,
}: {
  areas: readonly string[];
  computed: ComputedPlan;
}): UnchangedPlan {
  const { graph, settings } = computed.state;
  const dropped = new Set(computed.built.droppedSkillIds);

  const targets = getFocusTargets({ areas, graph, settings }).filter((target) =>
    [...target.skillIds].some((id) => dropped.has(id)),
  );

  if (targets.length === 0) {
    return { reason: "alreadyIn", status: "unchanged" };
  }

  return { ...findRemedy({ computed, targets }), reason: "cantMove", status: "unchanged" };
}
