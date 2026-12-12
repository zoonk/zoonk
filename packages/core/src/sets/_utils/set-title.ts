import "server-only";
import { type PathItem } from "../../plans/path/path-items";
import { type PlannedSet } from "./planned-set";
import { type SetClient, type SetFacts } from "./set-facts";

/**
 * What a set's lessons share one level above their chapters or topics, when they span several. An
 * area every skill of the plan shares, such as a one-course plan's course title, names the whole
 * goal rather than this set, so it doesn't count.
 */
function findSharedArea({
  facts,
  set,
}: {
  facts: Pick<SetFacts, "graph" | "items">;
  set: Pick<PlannedSet, "stops">;
}): string | null {
  const lessons = set.stops.flatMap((stop): PathItem[] => {
    const item = stop.kind === "lesson" && facts.items.find(({ key }) => key === stop.key);
    return item ? [item] : [];
  });

  const groups = new Set(lessons.map((lesson) => lesson.chapterId ?? lesson.skillId));

  if (groups.size < 2) {
    return null;
  }

  const areas = new Set(
    lessons.map(
      (lesson) => facts.graph.skills.find((skill) => skill.skillId === lesson.skillId)?.area,
    ),
  );

  const [area] = areas;

  if (areas.size !== 1 || !area) {
    return null;
  }

  return facts.graph.skills.some((skill) => skill.area !== area) ? area : null;
}

/**
 * A set is named by the chapter its lessons share, or the topic where they have no chapter. When
 * they span more than one, it's named by the subject or area they share among the plan's several,
 * or else by its first lesson's chapter or topic.
 */
export async function loadSetTitle({
  client,
  facts,
  set,
}: {
  client: SetClient;
  facts: SetFacts;
  set: Pick<PlannedSet, "chapterId" | "kind" | "phase" | "skillId" | "stops">;
}): Promise<string | null> {
  if (set.kind !== "lessons") {
    return null;
  }

  const area = findSharedArea({ facts, set });

  if (area) {
    return area;
  }

  if (set.chapterId) {
    const chapter = await client.chapter.findUnique({
      select: { title: true },
      where: { id: set.chapterId },
    });

    return chapter?.title ?? null;
  }

  if (set.skillId) {
    return facts.graph.skills.find((skill) => skill.skillId === set.skillId)?.name ?? null;
  }

  return facts.phaseNames[set.phase] || null;
}
