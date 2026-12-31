import { LESSONS_PER_STAGE } from "./cut-visits";
import { type PathItem } from "./path-item";

/** Enough to say the plan followed the mock, and few enough to read at a glance. */
const TOPICS_NAMED = 3;

type Lesson = Pick<PathItem, "kind" | "skillId" | "status"> & { lessons?: number | null };

/** By topic, how many lessons come before its next one. */
function placeTopics(items: readonly Lesson[]): Map<string, number> {
  const places = new Map<string, number>();
  const cursor = { lessons: 0 };

  for (const { kind, lessons, skillId, status } of items) {
    if (kind === "lesson" && status === "todo") {
      if (skillId && !places.has(skillId)) {
        places.set(skillId, cursor.lessons);
      }

      cursor.lessons += lessons ?? 1;
    }
  }

  return places;
}

/**
 * The topics whose next lesson comes at least a stage sooner than it did, soonest first. One whose
 * lessons just came back to the path counts, since nothing was coming before.
 */
export function listTopicsMovedAhead({
  after,
  before,
  skillIds,
}: {
  after: readonly Lesson[];
  before: readonly Lesson[];
  skillIds: readonly string[];
}): string[] {
  const was = placeTopics(before);
  const now = placeTopics(after);
  const placeOf = (skillId: string) => now.get(skillId) ?? Infinity;

  return skillIds
    .filter((id) => now.has(id) && (was.get(id) ?? Infinity) - placeOf(id) >= LESSONS_PER_STAGE)
    .toSorted((a, b) => placeOf(a) - placeOf(b))
    .slice(0, TOPICS_NAMED);
}
