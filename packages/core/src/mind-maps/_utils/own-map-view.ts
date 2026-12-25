import "server-only";
import { type LearnerMindMap, type MindMap, db } from "@zoonk/db";
import { type OwnMindMapView } from "../own-map-contract";
import { toMindMapImage, toMindMapOutline } from "./mind-map-view";
import { requestIsActive, resolveStandaloneMap } from "./standalone-map-run";

export const ownMapInclude = { with: { mindMap: true } } as const;

export type OwnMapRow = LearnerMindMap & { mindMap: MindMap | null };

/** Only a picture that passed its word check is shown. */
export function toCheckedImage(map: MindMap) {
  return map.imageCheckedAt ? toMindMapImage(map) : null;
}

/**
 * A map is `ready` once its run finished, and stays ready while a fixed outline's picture is drawn
 * again.
 */
export function getMapProgress(map: MindMap) {
  if ((map.status === "completed" || map.redrawOwedAt) && toMindMapOutline(map.structure)) {
    return "ready" as const;
  }

  if (map.status === "running") {
    return "drawing" as const;
  }

  return "failed" as const;
}

async function getOwnStatus(row: OwnMapRow): Promise<OwnMindMapView["status"]> {
  switch (row.status) {
    case "reading":
      return (await requestIsActive(row)) ? "reading" : "failed";
    case "linked":
      return row.mindMap ? getMapProgress(row.mindMap) : "failed";
    case "failed":
    case "notDrawn":
    case "refused":
      return row.status;
    default:
      return row.status satisfies never;
  }
}

async function loadNearMatches(rows: readonly OwnMapRow[]) {
  const ids = [
    ...new Set(rows.flatMap((row) => (row.status === "notDrawn" ? row.nearMapIds : []))),
  ];

  const maps =
    ids.length === 0
      ? []
      : await db.query.mindMaps.findMany({
          columns: { id: true, imageCheckedAt: true, slug: true, thumbnailUrl: true, title: true },
          where: { id: { in: [...ids] }, slug: { isNotNull: true }, visibility: "public" },
        });

  return new Map(maps.map((map) => [map.id, map]));
}

/** The learner's own words come back only to them; a shared map's page never shows them. */
export async function toOwnMindMapViews({
  rows,
}: {
  rows: readonly OwnMapRow[];
}): Promise<OwnMindMapView[]> {
  const near = await loadNearMatches(rows);

  return Promise.all(
    rows.map(async (row) => {
      const isPublic = row.mindMap?.visibility === "public";
      // A private map opens only for its owner, whatever row points at it.
      const visible = isPublic || row.mindMap?.ownerId === row.userId ? row.mindMap : null;
      const map = visible && (await resolveStandaloneMap(visible));

      return {
        createdAt: row.createdAt.toISOString(),
        generationId: row.runId,
        id: row.id,
        image: map ? toCheckedImage(map) : null,
        nearMatches:
          row.status === "notDrawn"
            ? row.nearMapIds.flatMap((id) => {
                const found = near.get(id);

                return found?.slug
                  ? [
                      {
                        slug: found.slug,
                        thumbnailUrl: found.imageCheckedAt ? found.thumbnailUrl : null,
                        title: found.title,
                      },
                    ]
                  : [];
              })
            : [],
        outline: map ? toMindMapOutline(map.structure) : null,
        shareCode: map && !isPublic ? map.shareCode : null,
        slug: isPublic && map ? map.slug : null,
        status: await getOwnStatus({ ...row, mindMap: map }),
        title: map?.title ?? row.title,
        visibility: map?.visibility ?? null,
        words: row.words,
      };
    }),
  );
}

export async function toOwnMindMapView({ row }: { row: OwnMapRow }): Promise<OwnMindMapView> {
  const [view] = await toOwnMindMapViews({ rows: [row] });

  if (!view) {
    throw new Error("An own mind map view is missing.");
  }

  return view;
}
