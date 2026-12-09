import { type PathItem } from "../../plans/path/path-items";
import { LEARN_KINDS } from "../../plans/planner/plan-item-rules";

const SET_LESSONS = 3;

/** A group that would leave one lesson over gives its last set this many. */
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
  group,
  items,
  prerequisites,
  size,
}: {
  group: readonly PathItem[];
  items: readonly PathItem[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  size: number;
}): PathItem[] {
  return group.slice(0, size).reduce<{ open: boolean; taken: PathItem[] }>(
    (state, lesson) => {
      if (!state.open || !lesson.lessonId) {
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
 * Cuts a goal's next set from its path: three lessons of one chapter (or of one topic, where
 * lessons have no chapter) and one phase, four when that would leave a single lesson over.
 * `prerequisites` maps a skill to the skills learned before it.
 */
export function cutSet({
  items,
  prerequisites = new Map(),
}: {
  items: readonly PathItem[];
  prerequisites?: ReadonlyMap<string, readonly string[]>;
}): SetCutResult {
  const first = items.find((item) => isLearnItem(item) && item.status === "todo");

  if (!first) {
    return { status: "noLessons" };
  }

  if (!first.lessonId) {
    return { status: "notOutlined" };
  }

  const group = items.filter(
    (item) =>
      isLearnItem(item) &&
      item.status === "todo" &&
      item.phase === first.phase &&
      getGroup(item) === getGroup(first),
  );

  const size = group.length === LAST_SET_LESSONS ? LAST_SET_LESSONS : SET_LESSONS;

  return {
    cut: {
      chapterId: first.chapterId,
      lessons: takeGroupLessons({ group, items, prerequisites, size }),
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
