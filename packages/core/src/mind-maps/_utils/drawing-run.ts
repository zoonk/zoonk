import "server-only";
import { type Filter, type GenerationStatus, db, matching, sameAs, tables } from "@zoonk/db";
import { readMapRun } from "../map-run";

type Drawing = { runId: string | null; status: GenerationStatus; updatedAt: Date };
type RunningChapter = { chapterId: string; runId: string | null; updatedAt: Date };

export async function resolveDrawing<T extends Drawing>({
  id,
  kind,
  releaseEnded,
  reload,
  row,
}: {
  id: string;
  kind: "chapter" | "standalone";
  releaseEnded: boolean;
  reload: () => Promise<T | null>;
  row: T;
}): Promise<T> {
  const { runId, updatedAt } = row;
  const active = await readMapRun({ id, kind, releaseEnded, runId });

  if (active !== null) {
    return { ...row, runId: active ?? runId };
  }

  const data = { runId: null, status: "failed" } as const;

  if (releaseEnded) {
    const where = {
      redrawOwedAt: { isNull: true },
      runId: sameAs(runId),
      status: "running",
      updatedAt: { eq: updatedAt },
    } satisfies Filter<"chapterMindMaps">;

    const released = await (kind === "chapter"
      ? db
          .update(tables.chapterMindMaps)
          .set(data)
          .where(matching.chapterMindMaps({ ...where, chapterId: id }))
      : db
          .update(tables.mindMaps)
          .set(data)
          .where(matching.mindMaps({ ...where, id })));

    if (released.rowCount) {
      return { ...row, ...data };
    }
  }

  // The drawing may have finished or changed hands while the runtime answered.
  const current = await reload();

  if (
    current &&
    (current.status !== "running" ||
      current.runId !== runId ||
      current.updatedAt.getTime() !== updatedAt.getTime())
  ) {
    return current;
  }

  return { ...row, ...data };
}

export function resolveChapterRun(row: RunningChapter, releaseEnded: boolean) {
  const { chapterId } = row;

  return resolveDrawing<Drawing>({
    id: chapterId,
    kind: "chapter",
    releaseEnded,
    reload: () =>
      db.query.chapterMindMaps.findFirst({ where: { chapterId } }).then((map) => map ?? null),
    row: { ...row, status: "running" },
  });
}
