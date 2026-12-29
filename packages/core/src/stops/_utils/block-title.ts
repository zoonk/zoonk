import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-item";
import { type Stage } from "../../plans/path/stages";
import { type PathFacts } from "./path-facts";

/** The lesson a block is named by: its first one the learner didn't skip. */
export function findShownLesson({
  lessons,
}: Pick<Stage<PathItem>, "lessons">): PathItem | undefined {
  return lessons.find((item) => item.status !== "skipped") ?? lessons[0];
}

/** A block is named by its chapter, or by its topic where lessons have no chapter yet. */
export async function loadBlockTitle({
  block,
  client,
  facts,
}: {
  block: Pick<Stage<PathItem>, "lessons">;
  client: TransactionClient;
  facts: Pick<PathFacts, "graph">;
}): Promise<string | null> {
  const first = findShownLesson(block);

  const chapter = first?.chapterId
    ? await client.query.chapters.findFirst({
        columns: { title: true },
        where: { id: first.chapterId },
      })
    : null;

  const topic = facts.graph.skills.find((skill) => skill.skillId === first?.skillId);
  return chapter?.title ?? topic?.name ?? first?.title ?? null;
}
