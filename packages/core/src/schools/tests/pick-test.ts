export type TestCandidate = { difficulty: number | null; id: string; skillId: string };

const DRAFT_LENGTH = 10;
/** An easy, a middle and a hard one: paper asks them all, and a screen two of them. */
const FIRST_TEST_PER_SKILL = 3;
export const FIRST_TEST_SKILLS = 6;
/** A child who hears each question is asked fewer. */
export const HEARD_TEST_SKILLS = 3;
const ASKED_PER_SKILL = 2;

function byLevel(a: TestCandidate, b: TestCandidate): number {
  return (a.difficulty ?? 0) - (b.difficulty ?? 0) || a.id.localeCompare(b.id);
}

/** A few of a list in the year's own order, from its first to its last, so a test isn't all about what comes first. */
export function spread<Item>(items: readonly Item[], most: number): Item[] {
  const length = Math.min(items.length, most);

  return Array.from({ length }, (_, turn) => Math.floor((turn * items.length) / length)).flatMap(
    (at) => items.slice(at, at + 1),
  );
}

/** One of each group in turn, so none is asked much more than another. */
export function takeInTurns<Item>(groups: readonly Item[][], most: number): Item[] {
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
    return spreadLevels([...fresh, ...met]).slice(0, perSkill);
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
export function spreadLevels<Item extends TestCandidate>(items: readonly Item[]): Item[] {
  const levels = [...Map.groupBy(items, ({ difficulty }) => difficulty ?? 0)]
    .toSorted(([a], [b]) => a - b)
    .map(([, level]) => level);

  return takeInTurns(levels, items.length);
}

/** The year's first: short, on the first few skills that have questions. */
export function pickFirstTest({
  candidates,
  skillIds,
}: Pick<Parameters<typeof pickTest>[0], "candidates" | "skillIds">): string[] {
  // Two topics may ask the same one.
  const asked = [...new Set(skillIds)]
    .filter((skillId) => candidates.some((item) => item.skillId === skillId))
    .slice(0, FIRST_TEST_SKILLS);

  return asked.flatMap((skillId) =>
    spreadLevels(candidates.filter((item) => item.skillId === skillId).toSorted(byLevel))
      .slice(0, FIRST_TEST_PER_SKILL)
      .toSorted(byLevel)
      .map(({ id }) => id),
  );
}

type FirstQuestion = { id: string; level: number; skillId: string | null };

function pickNear(pool: readonly FirstQuestion[], from: FirstQuestion, isRight: boolean) {
  const others = pool.filter(({ id }) => id !== from.id);
  const harder = others.find(({ level }) => level > from.level);
  const easier = others.findLast(({ level }) => level < from.level);
  return (isRight ? (harder ?? easier) : (easier ?? harder)) ?? others[0] ?? null;
}

/**
 * What a screen asks next in the year's first test, by a rule anyone can follow: each skill starts in the
 * middle, then a harder question after a right answer and an easier one after a wrong one, and on to the next
 * skill. Null when it's over.
 */
export function pickNextFirst({
  answers,
  questions,
}: {
  answers: readonly { isRight: boolean; questionId: string }[];
  questions: readonly FirstQuestion[];
}): string | null {
  const skills = Map.groupBy(questions, ({ id, skillId }) => skillId ?? id);

  for (const pool of skills.values()) {
    const inOrder = pool.toSorted((a, b) => a.level - b.level || a.id.localeCompare(b.id));
    const said = answers.filter(({ questionId }) => pool.some(({ id }) => id === questionId));
    const [first] = said;

    if (!first) {
      return inOrder[Math.floor((inOrder.length - 1) / 2)]?.id ?? null;
    }

    const from = inOrder.find(({ id }) => id === first.questionId);

    if (from && said.length < Math.min(ASKED_PER_SKILL, pool.length)) {
      return pickNear(inOrder, from, first.isRight)?.id ?? null;
    }
  }

  return null;
}

/** How many a screen asks each student, whichever they turn out to be. */
export function countFirst(questions: readonly { id: string; skillId: string | null }[]): number {
  return [...Map.groupBy(questions, ({ id, skillId }) => skillId ?? id).values()].reduce(
    (sum, pool) => sum + Math.min(ASKED_PER_SKILL, pool.length),
    0,
  );
}

/**
 * Another for one a test asks: the next question of the same skill and level that none of its questions is, going
 * around, so pressing again shows another and in the end the first. When the level has no more, the closest level.
 * Null when the skill has nothing else.
 */
export function pickAnother({
  asked: { itemId, skillId: asked },
  candidates,
  questions,
}: {
  asked: { itemId: string | null; skillId: string };
  candidates: readonly TestCandidate[];
  questions: readonly { itemId: string | null }[];
}): string | null {
  const from = itemId ?? "";
  const level = candidates.find(({ id }) => id === from)?.difficulty ?? 0;
  const used = new Set(questions.map((one) => one.itemId));

  const others = candidates.filter(
    ({ id, skillId }) => skillId === asked && id !== from && !used.has(id),
  );

  const nearest = Math.min(...others.map(({ difficulty }) => Math.abs((difficulty ?? 0) - level)));

  const close = others
    .filter(({ difficulty }) => Math.abs((difficulty ?? 0) - level) === nearest)
    .toSorted((a, b) => a.id.localeCompare(b.id));

  return (close.find(({ id }) => id > from) ?? close[0])?.id ?? null;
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
