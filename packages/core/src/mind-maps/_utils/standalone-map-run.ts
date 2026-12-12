import "server-only";
import { type LearnerMindMap, type MindMap, prisma } from "@zoonk/db";
import { readMapRun } from "../map-run";
import { resolveDrawing } from "./drawing-run";

export async function requestIsActive({ id, runId }: Pick<LearnerMindMap, "id" | "runId">) {
  if (
    !runId &&
    (await prisma.followUp.findFirst({ where: { failedAt: null, key: id, kind: "makeMindMap" } }))
  ) {
    return true;
  }

  return (await readMapRun({ id, kind: "request", runId })) !== null;
}

async function waitingForDrawing(mindMapId: string) {
  const maker = await prisma.learnerMindMap.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { mindMapId, origin: "made", status: "linked" },
  });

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
    reload: () => prisma.mindMap.findUnique({ where: { id } }),
    row: map,
  });
}

export async function releaseEndedDrawing(
  where: { id: string } | { languageIdentity: { identityKey: string; language: string } },
) {
  const map = await prisma.mindMap.findUnique({ where: { ...where, status: "running" } });

  if (map) {
    await resolveStandaloneMap(map, true);
  }
}
