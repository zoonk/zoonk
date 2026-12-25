import "server-only";
import { db } from "@zoonk/db";
import { resolveChapterRun } from "./_utils/drawing-run";
import { resolveStandaloneMap } from "./_utils/standalone-map-run";

/** A crashed workflow can't record its failure. Clear abandoned drawings even if nobody asks again. */
export async function releaseEndedMaps(): Promise<void> {
  const query = {
    limit: 100,
    orderBy: { updatedAt: "asc" },
    where: { redrawOwedAt: { isNull: true }, status: "running" },
  } as const;

  const [chapters, maps] = await Promise.all([
    db.query.chapterMindMaps.findMany(query),
    db.query.mindMaps.findMany(query),
  ]);

  const launches = await db.query.followUps.findMany({
    columns: { key: true },
    where: {
      failedAt: { isNull: true },
      key: { in: chapters.filter((row) => !row.runId).map((row) => `${row.chapterId}:launch`) },
      kind: "makeChapterMindMap",
    },
  });

  const pending = new Set(launches.map((launch) => launch.key));

  await Promise.all([
    ...chapters
      .filter((row) => row.runId || !pending.has(`${row.chapterId}:launch`))
      .map((row) => resolveChapterRun(row, true)),
    ...maps.map((map) => resolveStandaloneMap(map, true)),
  ]);
}
