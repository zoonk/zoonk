import "server-only";
import { type LearnerMindMap, type MindMap, prisma } from "@zoonk/db";
import { type OwnMindMapView } from "../own-map-contract";
import { isRunActive, toMindMapImage, toMindMapOutline } from "./mind-map-view";

export const ownMapInclude = { mindMap: true } as const;

export type OwnMapRow = LearnerMindMap & { mindMap: MindMap | null };

type MapState = Pick<
  MindMap,
  | "imageCheckedAt"
  | "imageHeight"
  | "imageUrl"
  | "imageWidth"
  | "redrawOwedAt"
  | "status"
  | "structure"
  | "thumbnailUrl"
  | "updatedAt"
>;

/** Only a picture that passed its word check is shown. */
export function toCheckedImage(map: MapState) {
  return map.imageCheckedAt ? toMindMapImage(map) : null;
}

/**
 * A map is `ready` once its run finished, and stays ready while a fixed outline's picture is drawn
 * again; one whose run stopped updating it failed.
 */
export function getMapProgress({ map, now }: { map: MapState; now: Date }) {
  if ((map.status === "completed" || map.redrawOwedAt) && toMindMapOutline(map.structure)) {
    return "ready" as const;
  }

  if ((map.status === "running" || map.status === "pending") && isRunActive({ now, row: map })) {
    return "drawing" as const;
  }

  return "failed" as const;
}

function getOwnStatus({ now, row }: { now: Date; row: OwnMapRow }): OwnMindMapView["status"] {
  switch (row.status) {
    case "reading":
      return isRunActive({ now, row }) ? "reading" : "failed";
    case "linked":
      return row.mindMap ? getMapProgress({ map: row.mindMap, now }) : "failed";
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
      : await prisma.mindMap.findMany({
          select: { id: true, imageCheckedAt: true, slug: true, thumbnailUrl: true, title: true },
          where: { id: { in: ids }, slug: { not: null }, visibility: "public" },
        });

  return new Map(maps.map((map) => [map.id, map]));
}

/** The learner's own words come back only to them; a shared map's page never shows them. */
export async function toOwnMindMapViews({
  now,
  rows,
}: {
  now: Date;
  rows: readonly OwnMapRow[];
}): Promise<OwnMindMapView[]> {
  const near = await loadNearMatches(rows);

  return rows.map((row) => {
    const isPublic = row.mindMap?.visibility === "public";
    // A private map opens only for its owner, whatever row points at it.
    const map = isPublic || row.mindMap?.ownerId === row.userId ? row.mindMap : null;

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
      status: getOwnStatus({ now, row: { ...row, mindMap: map } }),
      title: map?.title ?? row.title,
      visibility: map?.visibility ?? null,
      words: row.words,
    };
  });
}

export async function toOwnMindMapView({
  now,
  row,
}: {
  now: Date;
  row: OwnMapRow;
}): Promise<OwnMindMapView> {
  const [view] = await toOwnMindMapViews({ now, rows: [row] });

  if (!view) {
    throw new Error("An own mind map view is missing.");
  }

  return view;
}
