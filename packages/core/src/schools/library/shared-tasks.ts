import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { readSharedLibrary } from "../access/shared-library";
import { type SharedTask } from "./library-contract";
import { IS_READY } from "./plan-content";
import { writingTaskContentSchema } from "./writing-task-content";

const TASK_SELECT = {
  columns: { content: true, id: true, itemId: true, language: true, stage: true },
} as const;

function toSharedTask({
  content,
  ...task
}: Omit<SharedTask, "content"> & { content: unknown }): SharedTask {
  return { ...task, content: writingTaskContentSchema.parse(content) };
}

/** Everything of an item's to write, the newest first. */
export async function listItemTasks(itemId: string): Promise<SharedTask[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const rows = await readSharedLibrary((db) =>
    db.query.writingTasks.findMany({
      ...TASK_SELECT,
      orderBy: { version: "desc" },
      where: { ...IS_READY, itemId, schoolId: SHARED_LIBRARY },
    }),
  );

  return rows.map((row) => toSharedTask(row));
}

/** One of them at the version somebody opened, which never changes. */
export async function getSharedTask(taskId: string): Promise<SharedTask | null> {
  "use cache";
  cacheLife("catalog");

  const row = await readSharedLibrary((db) =>
    db.query.writingTasks
      .findFirst({ ...TASK_SELECT, where: { ...IS_READY, id: taskId, schoolId: SHARED_LIBRARY } })
      .then((task) => task ?? null),
  );

  return row && toSharedTask(row);
}
