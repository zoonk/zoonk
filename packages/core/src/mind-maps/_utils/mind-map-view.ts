import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type ChapterMindMap } from "@zoonk/db";
import { superscriptPowers } from "@zoonk/utils/plain-powers";
import {
  type ChapterMindMapView,
  type MindMapOutline,
  type MindMapStatus,
} from "../mind-map-contract";

export const MIND_MAP_STALE_AFTER_MS = 10 * 60 * 1000;

export type MindMapRow = Pick<
  ChapterMindMap,
  "imageHeight" | "imageUrl" | "imageWidth" | "status" | "structure" | "thumbnailUrl" | "updatedAt"
> & { redrawOwedAt?: Date | null };

/**
 * Excludes picture-only sketches; returns null for invalid stored structures. Its words are written
 * to be lettered on the picture, so a power comes as a caret; the text reads it raised, as drawn.
 */
export function toMindMapOutline(structure: unknown): MindMapOutline | null {
  const parsed = mindMapStructureSchema.safeParse(structure);

  if (!parsed.success) {
    return null;
  }

  const { branches, centralIdea, comparison, summary, title } = parsed.data;

  return {
    branches: branches.map(({ explanation, points, title: name }) => ({
      explanation: superscriptPowers(explanation),
      points: points.map((point) => superscriptPowers(point)),
      title: superscriptPowers(name),
    })),
    centralIdea: superscriptPowers(centralIdea),
    comparison: comparison && {
      columns: comparison.columns.map((column) => ({
        name: superscriptPowers(column.name),
        points: column.points.map((point) => superscriptPowers(point)),
      })),
      title: superscriptPowers(comparison.title),
    },
    summary: superscriptPowers(summary),
    title: superscriptPowers(title),
  };
}

export function toMindMapImage(row: MindMapRow | null): ChapterMindMapView["image"] {
  if (!row?.imageUrl || !row.thumbnailUrl || !row.imageWidth || !row.imageHeight) {
    return null;
  }

  return {
    height: row.imageHeight,
    thumbnailUrl: row.thumbnailUrl,
    url: row.imageUrl,
    width: row.imageWidth,
  };
}

export function isRunActive({ now, row }: { now: Date; row: Pick<MindMapRow, "updatedAt"> }) {
  return now.getTime() - row.updatedAt.getTime() < MIND_MAP_STALE_AFTER_MS;
}

/**
 * A finished map, or one whose run still updates it, is joined instead of drawn again. A run that
 * stopped updating its map left it failed, so the next request draws it anew.
 */
export function isDrawnOrDrawing({
  map,
  now,
}: {
  map: Pick<MindMapRow, "status" | "updatedAt">;
  now: Date;
}): boolean {
  return map.status === "completed" || (map.status === "running" && isRunActive({ now, row: map }));
}

/** A map that's owed counts as on its way, even while its run waits for a failed start's retry. */
export function getMindMapStatus({
  canHaveMap,
  lessonsToWrite,
  now,
  owed,
  row,
}: {
  canHaveMap: boolean;
  lessonsToWrite: number;
  now: Date;
  owed: boolean;
  row: MindMapRow | null;
}): MindMapStatus {
  if (!canHaveMap) {
    return "unavailable";
  }

  if (
    (row?.status === "completed" || row?.redrawOwedAt) &&
    row &&
    toMindMapOutline(row.structure)
  ) {
    return "ready";
  }

  if (owed || (row?.status === "running" && isRunActive({ now, row }))) {
    return lessonsToWrite > 0 ? "writingLessons" : "drawing";
  }

  return row && row.status !== "pending" ? "failed" : "available";
}

type ChapterMapFacts = Omit<Parameters<typeof getMindMapStatus>[0], "now"> & {
  chapterId: string;
  title: string;
};

/** Only a ready map hands out its picture and outline. */
export function toChapterMindMapView({
  facts,
  now,
  position,
  saved,
}: {
  facts: ChapterMapFacts;
  now: Date;
  position: number;
  saved: boolean;
}): ChapterMindMapView {
  const status = getMindMapStatus({ ...facts, now });
  const isReady = status === "ready";

  return {
    chapterId: facts.chapterId,
    image: isReady ? toMindMapImage(facts.row) : null,
    lessonsToWrite: facts.lessonsToWrite,
    outline: isReady ? toMindMapOutline(facts.row?.structure) : null,
    position,
    saved,
    status,
    title: facts.title,
  };
}
