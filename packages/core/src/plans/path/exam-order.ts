import { SET_LESSONS } from "../../sets/_utils/cut-set";
import { averageWeight } from "./area-shares";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph } from "./plan-state";
import { type QueueUnit } from "./plan-units";
import { getSteerFactor } from "./skill-order";

type Turn = { credit: number; queue: QueueUnit[]; weight: number };

type Requirements = ReadonlyMap<QueueUnit, QueueUnit[]>;

function dependencies({
  prerequisites,
  units,
}: {
  prerequisites: ReadonlyMap<string, readonly string[]>;
  units: QueueUnit[];
}): Requirements {
  const last = new Map<string, QueueUnit>();
  const shared = new Map<string, QueueUnit>();

  return new Map(
    units.map((unit) => {
      const needs = prerequisites.get(unit.skillId ?? "") ?? [];
      const previous = unit.sharedRun && shared.get(unit.sharedRun);
      const before = needs.flatMap((id) => last.get(id) ?? []);

      if (previous) {
        before.push(previous);
      }

      if (unit.skillId) {
        last.set(unit.skillId, unit);
      }

      if (unit.sharedRun) {
        shared.set(unit.sharedRun, unit);
      }

      return [unit, before];
    }),
  );
}

function takeLessons({
  next,
  placed,
  ready,
  turn,
}: {
  next: QueueUnit;
  placed: Set<QueueUnit>;
  ready: (unit: QueueUnit) => boolean;
  turn: Turn;
}) {
  const batch: QueueUnit[] = [];

  while (batch.length < SET_LESSONS) {
    const lesson = turn.queue.at(-1);

    if (!lesson || lesson.skillId !== next.skillId || !ready(lesson)) {
      break;
    }

    turn.queue.pop();
    placed.add(lesson);
    batch.push(lesson);

    if (lesson.lessons) {
      break;
    }
  }

  return batch.reduce((sum, lesson) => sum + (lesson.lessons ?? 1), 0);
}

/** Each eligible area earns its share of the lessons placed, and spends it when its turn comes. */
function orderPhase({
  extras,
  requirements,
  units,
  weights,
}: {
  extras: ReadonlySet<string>;
  requirements: Requirements;
  units: QueueUnit[];
  weights: ReadonlyMap<string, number>;
}) {
  const areas = Map.groupBy(units, (unit) => unit.area);

  if (areas.size < 2) {
    return units;
  }

  const turns = [...areas].map(([area, queue]) => ({
    credit: 0,
    queue: queue.toReversed(),
    weight: weights.get(area) ?? 1,
  }));

  const placed = new Set<QueueUnit>();

  const ready = (unit: QueueUnit) =>
    requirements.get(unit)?.every((prior) => placed.has(prior)) ?? true;

  while (placed.size < units.length) {
    const eligible = turns.flatMap((turn) => {
      const next = turn.queue.at(-1);

      return next && ready(next)
        ? [{ next, turn, weight: turn.weight * getSteerFactor(next) }]
        : [];
    });

    const listed = eligible.filter(({ next }) => !next.skillId || !extras.has(next.skillId));
    const available = listed.length > 0 ? listed : eligible;
    const total = available.reduce((sum, entry) => sum + entry.weight, 0);

    const due = ({ turn, weight }: (typeof available)[number]) =>
      turn.credit + (total > 0 ? (SET_LESSONS * weight) / total : 0);

    const chosen = available.reduce((best, entry) => (due(entry) > due(best) ? entry : best));
    const first = available.find(({ next }) => next.focused) ?? available[0];
    const { turn, next } = placed.size === 0 && first ? first : chosen;
    const size = takeLessons({ next, placed, ready, turn });

    if (total > 0) {
      for (const entry of available) {
        entry.turn.credit += (size * entry.weight) / total;
      }

      turn.credit -= size;
    }
  }

  return [...placed];
}

export function orderExamLessons({
  graph,
  prerequisites,
  skills,
  units,
}: {
  graph: PlanGraph;
  skills: readonly { beyondNotice: boolean; focused: boolean; skillId: string }[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  units: QueueUnit[];
}): QueueUnit[] {
  const extras = new Set(
    skills.filter((skill) => skill.beyondNotice && !skill.focused).map((skill) => skill.skillId),
  );

  const areas = Map.groupBy(graph.skills, (skill) => getSkillArea({ graph, skill }));
  const weights = new Map([...areas].map(([area, own]) => [area, averageWeight(own)]));

  return [...Map.groupBy(units, (unit) => unit.phase).values()].flatMap((phase) =>
    orderPhase({
      extras,
      requirements: dependencies({ prerequisites, units: phase }),
      units: phase,
      weights,
    }),
  );
}
