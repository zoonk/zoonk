import "server-only";
import { type LearnerMindMap, type MindMap, prisma } from "@zoonk/db";
import { readMapRun } from "../map-run";
import { resolveDrawing } from "./drawing-run";

export async function requestIsActive({ id, runId }: Pick<LearnerMindMap, "id" | "runId">) {
  if (
    !runId &&
    (await prisma.orm.public.FollowUp.where({
      failedAt: null,
      key: id,
      kind: "makeMindMap",
    }).first())
  ) {
    return true;
  }

  return (await readMapRun({ id, kind: "request", runId })) !== null;
}

async function waitingForDrawing(mindMapId: string) {
  const maker = await prisma.orm.public.LearnerMindMap.where({
    mindMapId,
    origin: "made",
    status: "linked",
  })
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .first();

  return maker && requestIsActive(maker);
}

export function isDrawnOrDrawing(map: MindMap) {
  return map.status === "completed" || map.status === "running" || map.redrawOwedAt !== null;
}

/** Before a drawing has an owner, the request can still be reading the learner's material. */
export async function resolveStandaloneMap(map: MindMap, releaseEnded = false): Promise<MindMap> {
  if (map.status !== "running" || map.redrawOwedAt) {
    return map;
  }

  const { id, runId } = map;

  if (!runId && (await waitingForDrawing(id))) {
    return map;
  }

  return resolveDrawing({
    id,
    kind: "standalone",
    releaseEnded,
    reload: () => prisma.orm.public.MindMap.where({ id }).first(),
    row: map,
  });
}

export async function releaseEndedDrawing(
  where: { id: string } | { identityKey: string; language: string },
) {
  const map = await prisma.orm.public.MindMap.where(where).where({ status: "running" }).first();

  if (map) {
    await resolveStandaloneMap(map, true);
  }
}
