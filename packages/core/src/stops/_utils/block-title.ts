import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-item";
import { type PathFacts } from "./path-facts";

/** What a block taught: its chapter, else its topic, else its first lesson. */
export async function loadBlockTitle({
  client,
  facts,
  lessons,
}: {
  client: Pick<TransactionClient, "chapter">;
  facts: Pick<PathFacts, "graph">;
  lessons: readonly PathItem[];
}): Promise<string | null> {
  const first = lessons.find((item) => item.status !== "skipped") ?? lessons[0];

  const chapter = first?.chapterId
    ? await client.chapter.findUnique({ select: { title: true }, where: { id: first.chapterId } })
    : null;

  const topic = facts.graph.skills.find((skill) => skill.skillId === first?.skillId);
  return chapter?.title ?? topic?.name ?? first?.title ?? null;
}
