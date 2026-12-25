import "server-only";
import { isDeepStrictEqual } from "node:util";
import { sameAs, sql, tables } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type WritingTask } from "../../library/official-units/writing-task";
import { changeSharedLibrary } from "../access/shared-library";
import { toJson } from "../work/to-json";
import { IS_READY } from "./plan-content";
import { swapText } from "./store-unit";
import { writingTaskChecksSchema, writingTaskContentSchema } from "./writing-task-content";

type LibraryDb = Parameters<Parameters<typeof changeSharedLibrary>[0]>[0];
type Place = { itemId: string; language: string; stage: ContentStage | null };

/** The next version of it. One never changes, so what a teacher has open stays what they read. */
async function addVersion({
  checks,
  content,
  db,
  place: { itemId, language, stage },
}: {
  checks: unknown;
  content: unknown;
  db: LibraryDb;
  place: Place;
}): Promise<void> {
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`writing:${itemId}`}, 0))::text`,
  );

  const last = await db.query.writingTasks.findFirst({
    orderBy: { version: "desc" },
    where: { itemId, language, schoolId: SHARED_LIBRARY, stage: sameAs(stage) },
  });

  const next = {
    checks: writingTaskChecksSchema.parse(checks),
    content: writingTaskContentSchema.parse(content),
  };

  // A run that saves twice saves once.
  if (
    last &&
    isDeepStrictEqual(writingTaskContentSchema.parse(last.content), next.content) &&
    isDeepStrictEqual(writingTaskChecksSchema.parse(last.checks), next.checks)
  ) {
    return;
  }

  await db
    .insert(tables.writingTasks)
    .values({
      checks: toJson(next.checks),
      content: toJson(next.content),
      itemId,
      language,
      stage,
      version: (last?.version ?? 0) + 1,
    });
}

/** The one way something to write reaches schools. Pass `tags` to `revalidateCourseContent`. */
export async function storeWritingTask({
  itemId,
  task: { findings, fixes, language, models, stage, status, ...content },
}: {
  itemId: string;
  task: WritingTask;
}): Promise<{ tags: string[] }> {
  await changeSharedLibrary((db) =>
    addVersion({
      checks: { findings, fixes, models, status },
      content,
      db,
      place: { itemId, language, stage },
    }),
  );

  return { tags: [SCHOOL_LIBRARY_CACHE_TAG] };
}

/** The newest version of it, whichever one somebody had open. Null when it isn't one of ours. */
export async function findNewestTask(db: LibraryDb, id: string) {
  const task = await db.query.writingTasks.findFirst({
    where: { ...IS_READY, id, schoolId: SHARED_LIBRARY },
  });

  return (
    task &&
    db.query.writingTasks.findFirst({
      orderBy: { version: "desc" },
      where: {
        ...IS_READY,
        itemId: task.itemId,
        language: task.language,
        schoolId: SHARED_LIBRARY,
        stage: sameAs(task.stage),
      },
    })
  );
}

/** The same with these words changed, or null when they're nowhere. An author's own words stay as they are. */
export function swapTaskText({
  content,
  swap,
}: {
  content: unknown;
  swap: { from: string; to: string };
}) {
  const { texts, ...asked } = writingTaskContentSchema.parse(content);
  const swapped = swapText({ swap, value: { asked, own: texts.filter(({ textId }) => !textId) } });

  if (!swapped) {
    return null;
  }

  const own = [...swapped.own];

  return {
    ...swapped.asked,
    texts: texts.map((text) => (text.textId ? text : (own.shift() ?? text))),
  };
}

/** Puts right wrong words in the newest one, as a version of its own. Only an approved content fix calls it. */
export async function correctTask({
  db,
  id,
  swap,
}: {
  db: LibraryDb;
  id: string;
  swap: { from: string; to: string };
}): Promise<boolean> {
  const task = await findNewestTask(db, id);
  const content = task && swapTaskText({ content: task.content, swap });

  if (!content) {
    return false;
  }

  await addVersion({
    checks: { ...writingTaskChecksSchema.parse(task.checks), corrects: [swap] },
    content,
    db,
    place: task,
  });

  return true;
}
