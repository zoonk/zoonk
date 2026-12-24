import "server-only";
import { type LearnerMindMap, type MindMap, db, desc } from "@zoonk/db";
import { readMapRun } from "../map-run";
import { resolveDrawing } from "./drawing-run";

export async function requestIsActive({ id, runId }: Pick<LearnerMindMap, "id" | "runId">) {
  if (
    !runId &&
    (await db.query.followUps.findFirst({
      where: { failedAt: { isNull: true }, key: id, kind: "makeMindMap" },
    }))
  ) {
    return true;
  }

  return (await readMapRun({ id, kind: "request", runId })) !== null;
}

async function waitingForDrawing(mindMapId: string) {
  const maker = await db.query.learnerMindMaps.findFirst({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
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
    reload: () => db.query.mindMaps.findFirst({ where: { id } }).then((row) => row ?? null),
    row: map,
  });
}

export async function releaseEndedDrawing(
  where: { id: string } | { languageIdentity: { identityKey: string; language: string } },
) {
  const map = await db.query.mindMaps.findFirst({ where: { ...where, status: "running" } });

  if (map) {
    await resolveStandaloneMap(map, true);
  }
}
