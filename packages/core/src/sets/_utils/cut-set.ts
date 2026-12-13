import { type PathItem } from "../../plans/path/path-items";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";

export const SET_LESSONS = 3;

/** A set takes this many when three would leave a single lesson over. */
const LAST_SET_LESSONS = 4;

export type SetCut = {
  chapterId: string | null;
  lessons: PathItem[];
  phase: number;
  skillId: string | null;
};

export type SetCutResult =
  | { cut: SetCut; status: "cut" }
  /** Lessons are left and the next one has no lesson to open yet. */
  | { status: "notOutlined" }
  | { status: "noLessons" };

export function isLearnItem(item: Pick<PathItem, "kind">): boolean {
  return LEARN_KINDS.has(item.kind);
}

/** Whether a lesson can join a set now: it has a lesson to open, or the cut only names the set. */
type CanJoin = (item: Pick<PathItem, "lessonId">) => boolean;

/** A topic or chapter not outlined yet, as the lessons it will hold once it is. */
function toOutlinedLessons(item: PathItem): PathItem[] {
  const count = isLearnItem(item) && item.lessonId === null ? Math.max(item.lessons ?? 1, 1) : 1;

  return Array.from({ length: count }, (_, index) =>
    index === 0 ? item : { ...item, key: `${item.key}#${index}` },
  );
}

function getGroup(item: Pick<PathItem, "chapterId" | "key" | "skillId">): string {
  return item.chapterId ?? item.skillId ?? item.key;
}

/** A skill is settled once no lesson that teaches it is left to study outside the set. */
function listUnsettledSkills({
  items,
  taken,
}: {
  items: readonly PathItem[];
  taken: readonly PathItem[];
}): Set<string> {
  const inSet = new Set(taken.map((item) => item.key));

  return new Set(
    items.flatMap((item) =>
      isLearnItem(item) && item.status === "todo" && item.skillId && !inSet.has(item.key)
        ? [item.skillId]
        : [],
    ),
  );
}

/**
 * The lessons a set takes: its group's next ones in path order, inside one phase. One that sits
 * after another group's lessons joins only when nothing it builds on is still to study outside the
 * set, so the cut never moves a lesson ahead of what it needs.
 */
function takeGroupLessons({
  canJoin,
  group,
  items,
  prerequisites,
  size,
}: {
  canJoin: CanJoin;
  group: readonly PathItem[];
  items: readonly PathItem[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  size: number;
}): PathItem[] {
  return group.slice(0, size).reduce<{ open: boolean; taken: PathItem[] }>(
    (state, lesson) => {
      if (!state.open || !canJoin(lesson)) {
        return { open: false, taken: state.taken };
      }

      const previous = state.taken.at(-1);

      const passesOver =
        previous !== undefined &&
        items
          .slice(items.indexOf(previous) + 1, items.indexOf(lesson))
          .some((between) => isLearnItem(between) && between.status === "todo");

      const unsettled = passesOver
        ? listUnsettledSkills({ items, taken: [...state.taken, lesson] })
        : new Set<string>();

      const needs = lesson.skillId ? (prerequisites.get(lesson.skillId) ?? []) : [];

      return needs.some((skillId) => unsettled.has(skillId))
        ? { open: false, taken: state.taken }
        : { open: true, taken: [...state.taken, lesson] };
    },
    { open: true, taken: [] },
  ).taken;
}

/**
 * A language unit's call closes the set that holds the unit's last lessons, so a set that reaches
 * them takes nothing after them.
 */
function endsCalledUnit({
  items,
  taken,
}: {
  items: readonly PathItem[];
  taken: readonly PathItem[];
}): boolean {
  const inSet = new Set(taken.map((lesson) => lesson.key));

  return items.some(
    (call) =>
      call.kind === "checkpoint" &&
      call.status === "todo" &&
      taken.some((lesson) => lesson.chapterId === call.chapterId) &&
      !items.some(
        (item) =>
          isLearnItem(item) &&
          item.status === "todo" &&
          item.chapterId === call.chapterId &&
          !inSet.has(item.key),
      ),
  );
}

/**
 * Fills a set that its own chapter or topic left short with the phase's next lessons in path
 * order. Taking them in order pulls nothing ahead of what it builds on, and it stops at a lesson
 * that has nothing to open yet.
 */
function fillFromPhase({
  canJoin,
  items,
  left,
  taken,
}: {
  canJoin: CanJoin;
  items: readonly PathItem[];
  /** The phase's lessons left to study, in path order. */
  left: readonly PathItem[];
  taken: readonly PathItem[];
}): PathItem[] {
  const inSet = new Set(taken.map((lesson) => lesson.key));

  return left
    .filter((lesson) => !inSet.has(lesson.key))
    .reduce<{ open: boolean; taken: PathItem[] }>(
      (state, lesson) =>
        state.open &&
        state.taken.length < SET_LESSONS &&
        canJoin(lesson) &&
        !endsCalledUnit({ items, taken: state.taken })
          ? { open: true, taken: [...state.taken, lesson] }
          : { open: false, taken: state.taken },
      { open: true, taken: [...taken] },
    ).taken;
}

/**
 * A fourth lesson joins a set of three when it would otherwise be left over alone: the last lesson
 * of a chapter or topic the set is already in, or the phase's last lesson.
 */
function withLessonLeftOver({
  canJoin,
  items,
  left,
  taken,
}: {
  canJoin: CanJoin;
  items: readonly PathItem[];
  left: readonly PathItem[];
  taken: readonly PathItem[];
}): PathItem[] {
  const inSet = new Set(taken.map((lesson) => lesson.key));
  const [next, ...after] = left.filter((lesson) => !inSet.has(lesson.key));

  if (taken.length !== SET_LESSONS || !next || !canJoin(next) || endsCalledUnit({ items, taken })) {
    return [...taken];
  }

  const group = getGroup(next);

  const endsGroup =
    taken.some((lesson) => getGroup(lesson) === group) &&
    !after.some((lesson) => getGroup(lesson) === group);

  return endsGroup || after.length === 0 ? [...taken, next] : [...taken];
}

/**
 * Cuts a goal's next set from its path: three lessons whenever its phase has three left. It takes
 * its chapter's next lessons first (or its topic's, where lessons have no chapter), then fills up
 * with the phase's next ones in path order, and has four when that would otherwise leave a single
 * lesson over. Only a phase's last set, or one that reaches a lesson with nothing to open yet, is
 * shorter. `chapterId` and `skillId` are its first lesson's. `prerequisites` maps a skill to the
 * skills learned before it. `asIfOutlined` cuts the set its lessons will make once they're all
 * outlined, to name a set before it can open: a topic not outlined yet counts as the lessons it holds.
 */
export function cutSet({
  items: path,
  asIfOutlined = false,
  prerequisites = new Map(),
}: {
  items: readonly PathItem[];
  asIfOutlined?: boolean;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
}): SetCutResult {
  const canJoin: CanJoin = (item) => asIfOutlined || item.lessonId !== null;
  const items = asIfOutlined ? path.flatMap((item) => toOutlinedLessons(item)) : path;

  const first = items.find((item) => isLearnItem(item) && item.status === "todo");

  if (!first) {
    return { status: "noLessons" };
  }

  if (!canJoin(first)) {
    return { status: "notOutlined" };
  }

  const left = items.filter(
    (item) => isLearnItem(item) && item.status === "todo" && item.phase === first.phase,
  );

  const group = left.filter((item) => getGroup(item) === getGroup(first));
  const size = group.length === LAST_SET_LESSONS ? LAST_SET_LESSONS : SET_LESSONS;
  const own = takeGroupLessons({ canJoin, group, items, prerequisites, size });
  const filled = fillFromPhase({ canJoin, items, left, taken: own });

  return {
    cut: {
      chapterId: first.chapterId,
      lessons: withLessonLeftOver({ canJoin, items, left, taken: filled }),
      phase: first.phase,
      skillId: first.skillId,
    },
    status: "cut",
  };
}

/** The path as it stands once a set's lessons are studied, for working out what follows it. */
export function withoutCut({
  cut,
  items,
}: {
  cut: Pick<SetCut, "lessons">;
  items: readonly PathItem[];
}): PathItem[] {
  const keys = new Set(cut.lessons.map((lesson) => lesson.key));
  return items.map((item) => (keys.has(item.key) ? { ...item, status: "done" } : item));
}
