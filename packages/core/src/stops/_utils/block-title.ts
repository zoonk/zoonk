import "server-only";
import { type TransactionClient, param, preparedRead, prisma } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-item";
import { type PathBlock } from "../../plans/path/path-stages";
import { type PathFacts } from "./path-facts";

/** The lesson a block is named by: its first one the learner didn't skip. */
export function findShownLesson({ lessons }: PathBlock<PathItem>): PathItem | undefined {
  return lessons.find((item) => item.status !== "skipped") ?? lessons[0];
}

const readChapterTitle = preparedRead({ chapterId: param.uuid }, (values) =>
  prisma.orm.public.Chapter.where({ id: values.chapterId }).select("title").prepared.first(),
);

/** A block is named by its chapter, or by its topic where lessons have no chapter yet. */
export async function loadBlockTitle({
  block,
  client,
  facts,
}: {
  block: PathBlock<PathItem>;
  client: TransactionClient;
  facts: Pick<PathFacts, "graph">;
}): Promise<string | null> {
  const first = findShownLesson(block);

  const chapter = first?.chapterId
    ? await readChapterTitle({ chapterId: first.chapterId }, client)
    : null;

  const topic = facts.graph.skills.find((skill) => skill.skillId === first?.skillId);
  return chapter?.title ?? topic?.name ?? first?.title ?? null;
}
