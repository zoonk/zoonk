import "server-only";
import { prisma } from "@zoonk/db";
import { resolveChapterRun } from "./_utils/drawing-run";
import { resolveStandaloneMap } from "./_utils/standalone-map-run";

/** A crashed workflow can't record its failure. Clear abandoned drawings even if nobody asks again. */
export async function releaseEndedMaps(): Promise<void> {
  const query = {
    orderBy: { updatedAt: "asc" },
    take: 100,
    where: { redrawOwedAt: null, status: "running" },
  } as const;

  const [chapters, maps] = await Promise.all([
    prisma.chapterMindMap.findMany(query),
    prisma.mindMap.findMany(query),
  ]);

  const launches = await prisma.followUp.findMany({
    select: { key: true },
    where: {
      failedAt: null,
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
