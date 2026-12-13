import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type ChapterMindMap } from "@zoonk/db";
import { superscriptPowers } from "@zoonk/utils/plain-powers";
import {
  type ChapterMindMapView,
  type MindMapOutline,
  type MindMapStatus,
} from "../mind-map-contract";

export type MindMapRow = Pick<
  ChapterMindMap,
  | "imageHeight"
  | "imageUrl"
  | "imageWidth"
  | "runId"
  | "status"
  | "structure"
  | "thumbnailUrl"
  | "updatedAt"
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

/** A map that's owed counts as on its way, even while its run waits for a failed start's retry. */
export function getMindMapStatus({
  canHaveMap,
  lessonsToWrite,
  claimed,
  owed,
  row,
}: {
  canHaveMap: boolean;
  lessonsToWrite: number;
  claimed: boolean;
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

  if (owed || row?.status === "running") {
    return lessonsToWrite > 0 ? "writingLessons" : "drawing";
  }

  return claimed && row && row.status !== "pending" ? "failed" : "available";
}

type ChapterMapFacts = Parameters<typeof getMindMapStatus>[0] & {
  chapterId: string;
  title: string;
};

/** Only a ready map hands out its picture and outline. */
export function toChapterMindMapView({
  facts,
  position,
  saved,
}: {
  facts: ChapterMapFacts;
  position: number;
  saved: boolean;
}): ChapterMindMapView {
  const status = getMindMapStatus(facts);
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
