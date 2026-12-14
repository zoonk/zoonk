import { type MasteryState } from "@zoonk/db";

const GAP_BY_STATE: Record<Exclude<MasteryState, "new">, number> = {
  learning: 0.6,
  mastered: 0.1,
  solid: 0.3,
};

/**
 * FSRS starts a wrong or "I don't know yet" first answer near a fifth of a day and a right one at a
 * day or more.
 */
const RECALLED_STABILITY_DAYS = 1;

const FOCUS_WEIGHT_FACTOR = 2;

export function getSteerFactor({
  focused,
  reduced,
}: {
  focused?: boolean;
  reduced?: boolean;
}): number {
  if (focused) {
    return FOCUS_WEIGHT_FACTOR;
  }

  return reduced ? 1 / FOCUS_WEIGHT_FACTOR : 1;
}

/** How a recent mock missed a topic the plan hasn't taught yet: `shortPart` when its part fell under its minimum. */
export type MockMiss = "missed" | "shortPart";

/** Modest, so a missed topic moves ahead of its peers without outweighing the exam's own weights. */
const MOCK_MISS_FACTORS: Record<MockMiss, number> = { missed: 1.5, shortPart: 2 };

const UNCERTAINTY_WEIGHT = 0.5;

export type SkillReadiness = {
  retrievabilityAtTarget: number | null;
  reps?: number;
  /** FSRS stability, in days. */
  stability: number;
  state: MasteryState;
};

function isRecalled(
  readiness: SkillReadiness | undefined,
): readiness is SkillReadiness & { state: Exclude<MasteryState, "new"> } {
  return (
    readiness !== undefined &&
    readiness.state !== "new" &&
    readiness.stability >= RECALLED_STABILITY_DAYS
  );
}

function getUncertainty(readiness: SkillReadiness): number {
  return 1 / (1 + (readiness.reps ?? 0));
}

export function getExamValue({
  mockMiss,
  readiness,
  weight,
}: {
  mockMiss?: MockMiss;
  readiness: SkillReadiness | undefined;
  weight: number;
}): number {
  if (!isRecalled(readiness)) {
    return mockMiss ? weight * MOCK_MISS_FACTORS[mockMiss] : weight;
  }

  const gap = GAP_BY_STATE[readiness.state];
  const forgettingRisk = 1 - (readiness.retrievabilityAtTarget ?? 0);
  const uncertainty = 1 + UNCERTAINTY_WEIGHT * getUncertainty(readiness);

  return weight * gap * forgettingRisk * uncertainty;
}

function findInheritedValue({
  dependents,
  memo,
  skillId,
  values,
  visiting,
}: {
  dependents: ReadonlyMap<string, readonly string[]>;
  memo: Map<string, number>;
  skillId: string;
  values: ReadonlyMap<string, number>;
  visiting: ReadonlySet<string>;
}): number {
  const known = memo.get(skillId);

  if (known !== undefined) {
    return known;
  }

  const inside = new Set([...visiting, skillId]);

  const opened = (dependents.get(skillId) ?? [])
    .filter((dependentId) => !inside.has(dependentId))
    .map((dependentId) =>
      findInheritedValue({ dependents, memo, skillId: dependentId, values, visiting: inside }),
    );

  const value = Math.max(values.get(skillId) ?? 0, ...opened);
  memo.set(skillId, value);

  return value;
}

export function inheritValues({
  prerequisites,
  values,
}: {
  prerequisites: ReadonlyMap<string, readonly string[]>;
  values: ReadonlyMap<string, number>;
}): Map<string, number> {
  const dependents = [...prerequisites].reduce((map, [skillId, required]) => {
    required
      .filter((id) => values.has(id) && values.has(skillId) && id !== skillId)
      .forEach((id) => map.set(id, [...(map.get(id) ?? []), skillId]));

    return map;
  }, new Map<string, string[]>());

  const memo = new Map<string, number>();

  return new Map(
    [...values.keys()].map((skillId) => [
      skillId,
      findInheritedValue({ dependents, memo, skillId, values, visiting: new Set() }),
    ]),
  );
}

export function listBuiltOnSkills({
  prerequisites,
  skillIds,
}: {
  prerequisites: ReadonlyMap<string, readonly string[]>;
  skillIds: Iterable<string>;
}): Set<string> {
  const given = new Set(skillIds);
  const seen = new Set<string>();
  const pending = [...given];

  while (pending.length > 0) {
    const skillId = pending.pop() ?? "";

    (prerequisites.get(skillId) ?? [])
      .filter((id) => !seen.has(id) && !given.has(id))
      .forEach((id) => {
        seen.add(id);
        pending.push(id);
      });
  }

  return seen;
}

/** Skills are shared, so another goal's graph can store an edge the other way and close a cycle. */
export function keepTeachingOrder({
  prerequisites,
  skillIds,
}: {
  prerequisites: ReadonlyMap<string, readonly string[]>;
  skillIds: readonly string[];
}): Map<string, string[]> {
  const positions = new Map(skillIds.map((skillId, index) => [skillId, index]));

  const isBefore = (prerequisiteId: string, skillId: string) =>
    (positions.get(prerequisiteId) ?? Infinity) < (positions.get(skillId) ?? -Infinity);

  return new Map(
    [...prerequisites].map(([skillId, required]) => [
      skillId,
      required.filter((prerequisiteId) => isBefore(prerequisiteId, skillId)),
    ]),
  );
}

function isAvailable({
  placed,
  prerequisites,
  skillId,
}: {
  placed: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  skillId: string;
}): boolean {
  return (prerequisites.get(skillId) ?? []).every((id) => placed.has(id));
}

function pickNext<TSkill extends { skillId: string }>({
  compare,
  placed,
  prerequisites,
  remaining,
}: {
  compare: (a: TSkill, b: TSkill) => number;
  placed: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  remaining: readonly TSkill[];
}): TSkill | null {
  const available = remaining.filter((skill) =>
    isAvailable({ placed, prerequisites, skillId: skill.skillId }),
  );

  /** A cycle the graph normalizer missed must not stall the plan: fall back to the best left. */
  const pool = available.length > 0 ? available : remaining;

  return pool.reduce<TSkill | null>(
    (best, skill) => (best === null || compare(skill, best) < 0 ? skill : best),
    null,
  );
}

export function orderSkills<TSkill extends { skillId: string }>({
  compare,
  prerequisites,
  skills,
}: {
  compare: (a: TSkill, b: TSkill) => number;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  skills: readonly TSkill[];
}): TSkill[] {
  const ids = new Set(skills.map((skill) => skill.skillId));

  const inList = new Map(
    [...prerequisites].map(([skillId, required]) => [
      skillId,
      required.filter((id) => ids.has(id) && id !== skillId),
    ]),
  );

  // Grown in place: copying both per skill cost a real-size exam a twentieth of each build.
  const placed = new Set<string>();
  const ordered: TSkill[] = [];

  skills.forEach(() => {
    const remaining = skills.filter((skill) => !placed.has(skill.skillId));
    const next = pickNext({ compare, placed, prerequisites: inList, remaining });

    if (next) {
      ordered.push(next);
      placed.add(next.skillId);
    }
  });

  return ordered;
}
