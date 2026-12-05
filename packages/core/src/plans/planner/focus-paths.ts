import { splitClosing } from "./core-first";
import { type QueueUnit } from "./plan-units";

type FocusPaths = {
  focused: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
};

/** A skill's core, or the whole of one kept whole (an outcome): what a path needs from it. */
function isPathCore(unit: QueueUnit): unit is QueueUnit & { skillId: string } {
  return unit.kind === "lesson" && unit.skillId !== null && !unit.depth && !unit.inProgress;
}

function sumCoreMinutes(units: readonly QueueUnit[]): Map<string, number> {
  return units
    .filter((unit) => isPathCore(unit))
    .reduce(
      (skills, unit) => skills.set(unit.skillId, (skills.get(unit.skillId) ?? 0) + unit.minutes),
      new Map<string, number>(),
    );
}

function listPath({
  kept,
  minutes,
  prerequisites,
  skillId,
}: {
  kept: ReadonlySet<string>;
  minutes: ReadonlyMap<string, number>;
  prerequisites: FocusPaths["prerequisites"];
  skillId: string;
}): Set<string> {
  const walk = (id: string, path: Set<string>): Set<string> => {
    if (path.has(id) || kept.has(id) || !minutes.has(id)) {
      return path;
    }

    path.add(id);
    (prerequisites.get(id) ?? []).forEach((required) => walk(required, path));
    return path;
  };

  return walk(skillId, new Set());
}

/**
 * The cores a plan short on time keeps: each focused skill with the cores it builds on, while the
 * whole path fits, then the others in teaching order. Without this, the cut falls on whatever
 * comes last, so a focus on a later area that builds on earlier ones could never bring it in.
 */
function chooseKept({
  budget,
  minutes,
  order,
  paths,
}: {
  budget: number;
  minutes: ReadonlyMap<string, number>;
  order: readonly string[];
  paths: FocusPaths;
}): Set<string> {
  const kept = new Set<string>();

  const keep = (skillIds: readonly string[], left: number): number =>
    skillIds.reduce((room, skillId) => {
      const path = listPath({ kept, minutes, prerequisites: paths.prerequisites, skillId });
      const cost = [...path].reduce((sum, id) => sum + (minutes.get(id) ?? 0), 0);

      if (path.size === 0 || cost > room) {
        return room;
      }

      path.forEach((id) => kept.add(id));
      return room - cost;
    }, left);

  const left = keep(
    order.filter((skillId) => paths.focused.has(skillId)),
    budget,
  );

  keep(order, left);
  return kept;
}

/**
 * Null when the focus changes nothing: no core is cut, no focused core is pending, or the cut
 * already keeps every focused core. Kept cores stay in teaching order, so phases keep theirs.
 */
export function keepFocusPaths({
  dropped,
  paths,
  units,
}: {
  dropped: readonly QueueUnit[];
  paths: FocusPaths;
  units: readonly QueueUnit[];
}): QueueUnit[] | null {
  const cut = sumCoreMinutes(dropped);
  const minutes = sumCoreMinutes(units);
  const missing = [...cut.values()].reduce((sum, value) => sum + value, 0);

  const focusCut = [...cut.keys()].some((skillId) => paths.focused.has(skillId));

  if (missing <= 0 || !focusCut) {
    return null;
  }

  const total = [...minutes.values()].reduce((sum, value) => sum + value, 0);
  const order = [...minutes.keys()];
  const kept = chooseKept({ budget: total - missing, minutes, order, paths });
  const isLeftOut = (unit: QueueUnit) => isPathCore(unit) && !kept.has(unit.skillId);
  const { closing, rest } = splitClosing(units);
  const depthStart = rest.findIndex((unit) => unit.depth);
  const coreEnd = depthStart === -1 ? rest.length : depthStart;
  const cores = rest.slice(0, coreEnd);

  return [
    ...cores.filter((unit) => !isLeftOut(unit)),
    ...cores.filter((unit) => isLeftOut(unit)),
    ...rest.slice(coreEnd),
    ...(closing ? [closing] : []),
  ];
}
