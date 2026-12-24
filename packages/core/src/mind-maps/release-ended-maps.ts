import "server-only";
import { prisma } from "@zoonk/db";
import { resolveChapterRun } from "./_utils/drawing-run";
import { resolveStandaloneMap } from "./_utils/standalone-map-run";

const MAPS_PER_SWEEP = 100;

/** A crashed workflow can't record its failure. Clear abandoned drawings even if nobody asks again. */
export async function releaseEndedMaps(): Promise<void> {
  const [chapters, maps] = await Promise.all([
    prisma.orm.public.ChapterMindMap.where({ redrawOwedAt: null, status: "running" })
      .orderBy((row) => row.updatedAt.asc())
      .limit(MAPS_PER_SWEEP)
      .all(),
    prisma.orm.public.MindMap.where({ redrawOwedAt: null, status: "running" })
      .orderBy((row) => row.updatedAt.asc())
      .limit(MAPS_PER_SWEEP)
      .all(),
  ]);

  const launchKeys = chapters
    .filter((chapter) => !chapter.runId)
    .map((chapter) => `${chapter.chapterId}:launch`);

  const launches = await prisma.orm.public.FollowUp.where({
    failedAt: null,
    kind: "makeChapterMindMap",
  })
    .where((row) => row.key.in(launchKeys))
    .select("key")
    .all();

  const pending = new Set(launches.map((launch) => launch.key));

  await Promise.all([
    ...chapters
      .filter((row) => row.runId || !pending.has(`${row.chapterId}:launch`))
      .map((row) => resolveChapterRun(row, true)),
    ...maps.map((map) => resolveStandaloneMap(map, true)),
  ]);
}
