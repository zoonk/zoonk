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

/** How the latest mock missed a topic: `shortPart` when its part fell under its minimum. */
export type MockMiss = "missed" | "shortPart";

/** Modest, so a missed topic moves ahead of its peers without outweighing the exam's own weights. */
const MOCK_MISS_FACTORS: Record<MockMiss, number> = { missed: 1.5, shortPart: 2 };

/** What a topic's lessons can still win a learner: its worth on the exam, less what they know of it. */
export function getExamValue({
  known,
  mockMiss,
  steer,
  worth,
}: {
  known: number;
  mockMiss?: MockMiss;
  steer: { focused: boolean; reduced: boolean };
  worth: number;
}): number {
  return worth * (1 - known) * getSteerFactor(steer) * (mockMiss ? MOCK_MISS_FACTORS[mockMiss] : 1);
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
