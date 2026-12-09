import "server-only";
import { type PlannedSet } from "./planned-set";
import { type SetClient, type SetFacts } from "./set-facts";

/** The chapter's title, or the topic's name where the set's lessons have no chapter. */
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
