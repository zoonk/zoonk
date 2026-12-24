export type TestCandidate = { difficulty: number | null; id: string; skillId: string };

const DRAFT_LENGTH = 10;
/** Enough to say what a class brings without taking a morning. */
const FIRST_TEST_PER_SKILL = 2;

function byLevel(a: TestCandidate, b: TestCandidate): number {
  return (a.difficulty ?? 0) - (b.difficulty ?? 0) || a.id.localeCompare(b.id);
}

/** One question of each skill in turn, so none is asked much more than another. */
function takeInTurns(groups: readonly TestCandidate[][], most: number): TestCandidate[] {
  const longest = Math.max(0, ...groups.map((group) => group.length));

  return Array.from({ length: longest }, (_, turn) => groups.flatMap((group) => group[turn] ?? []))
    .flat()
    .slice(0, most);
}

/**
 * A draft by rules a teacher could follow by hand: every skill taught since the last test, in the order it
 * was taught, easy questions before hard ones, and those the class hasn't met before the ones it has.
 */
export function pickTest({
  askedItemIds,
  candidates,
  perSkill = DRAFT_LENGTH,
  skillIds,
}: {
  askedItemIds: ReadonlySet<string>;
  candidates: readonly TestCandidate[];
  perSkill?: number;
  /** In the order they were taught. */
  skillIds: readonly string[];
}): string[] {
  const groups = skillIds.map((skillId) => {
    const own = candidates.filter((item) => item.skillId === skillId);
    const fresh = own.filter(({ id }) => !askedItemIds.has(id)).toSorted(byLevel);
    const met = own.filter(({ id }) => askedItemIds.has(id)).toSorted(byLevel);
    return spread([...fresh, ...met]).slice(0, perSkill);
  });

  const picked = takeInTurns(groups, DRAFT_LENGTH);

  return skillIds.flatMap((skillId) =>
    picked
      .filter((item) => item.skillId === skillId)
      .toSorted(byLevel)
      .map(({ id }) => id),
  );
}

/** The levels in turn, so three questions of a skill aren't its three easiest. */
function spread(items: readonly TestCandidate[]): TestCandidate[] {
  const levels = [...Map.groupBy(items, ({ difficulty }) => difficulty ?? 0)]
    .toSorted(([a], [b]) => a - b)
    .map(([, level]) => level);

  return takeInTurns(levels, items.length);
}

export function pickFirstTest(
  input: Omit<Parameters<typeof pickTest>[0], "askedItemIds" | "perSkill">,
): string[] {
  return pickTest({ ...input, askedItemIds: new Set(), perSkill: FIRST_TEST_PER_SKILL });
}

/**
 * The next question of the same skill and level, going around, so pressing again shows another and in the end
 * the first. When the level has no more, the closest level. Null when the skill has nothing else.
 */
export function pickSwap({
  candidates,
  from,
  used,
}: {
  candidates: readonly TestCandidate[];
  from: TestCandidate;
  used: ReadonlySet<string>;
}): string | null {
  const level = from.difficulty ?? 0;

  const others = candidates.filter(
    ({ id, skillId }) => skillId === from.skillId && id !== from.id && !used.has(id),
  );

  const nearest = Math.min(...others.map(({ difficulty }) => Math.abs((difficulty ?? 0) - level)));

  const close = others
    .filter(({ difficulty }) => Math.abs((difficulty ?? 0) - level) === nearest)
    .toSorted((a, b) => a.id.localeCompare(b.id));

  return (close.find(({ id }) => id > from.id) ?? close[0])?.id ?? null;
}

/** Half of them, with something on each skill, for whoever needs more time on each. */
export function pickShort<Question extends { id: string; skillId: string | null }>(
  questions: readonly Question[],
): Question[] {
  const groups = [...Map.groupBy(questions, ({ id, skillId }) => skillId ?? id).values()];
  const wanted = Math.max(groups.length, Math.ceil(questions.length / 2));
  const longest = Math.max(0, ...groups.map((group) => group.length));

  const picked = new Set(
    Array.from({ length: longest }, (_, turn) => groups.flatMap((group) => group[turn] ?? []))
      .flat()
      .slice(0, wanted),
  );

  return questions.filter((question) => picked.has(question));
}
