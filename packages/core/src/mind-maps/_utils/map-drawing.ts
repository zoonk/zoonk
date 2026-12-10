import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type GenerationStatus } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { readStoredFile } from "../../files/read-stored-file";
import { saveMindMapImage } from "./save-mind-map-image";

export type MindMapAnalytics = Pick<AiGenerationContext, "distinctId" | "goalId"> & {
  runId: string;
};

/** What drawing reads from a map's row, chapter map or standalone map alike. */
type DrawingRow = {
  generatedAt: Date | null;
  imageUrl: string | null;
  language: string;
  /** Who a private map's picture belongs to; null for shared maps. */
  ownerId: string | null;
  /**
   * Written from the library alone (a public chapter's lessons), so its prompts may reach any
   * provider. A standalone map's text was read from someone's words, so it never is.
   */
  libraryOnly: boolean;
  /** The run finishes the map itself after the check (a chapter's redraw, a standalone map). */
  keepRunning: boolean;
  /** The picture shows only once it passed its check, so whoever asked waits on the check. */
  shownAfterCheck: boolean;
  runId: string | null;
  structure: unknown;
};

type DrawingData = {
  generatedAt?: Date;
  imageCheckedAt?: Date | null;
  imageHeight?: number | null;
  imageModel?: string | null;
  imageUrl?: string | null;
  imageWidth?: number | null;
  status?: GenerationStatus;
  thumbnailUrl?: string | null;
};

type DrawingWhere = { imageUrl?: string; runId: string };

/** One map's row: the chapter's map or a standalone map, so both draw through the same steps. */
export type DrawingRows = {
  find: () => Promise<DrawingRow | null>;
  /** Updates the map only where the filter still holds, so a run that lost the map writes nothing. */
  update: (args: { data: DrawingData; where: DrawingWhere }) => Promise<unknown>;
  /** Names the map in errors and logs. */
  label: string;
};

export function toDrawingContext({
  analytics,
  libraryOnly,
}: {
  analytics: MindMapAnalytics;
  libraryOnly: boolean;
}): AiGenerationContext {
  return {
    contentScope: libraryOnly ? "shared" : "personal",
    distinctId: analytics.distinctId,
    goalId: analytics.goalId,
    traceId: analytics.runId,
  };
}

const NO_IMAGE = {
  imageCheckedAt: null,
  imageHeight: null,
  imageModel: null,
  imageUrl: null,
  imageWidth: null,
  thumbnailUrl: null,
} as const;

export type DrawnMindMap = { image: Uint8Array; model: string };

/** Without corrections returns null for an already-stored picture. Store in a separate durable step to avoid paying twice. */
export async function drawMap({
  analytics,
  corrections = [],
  rows,
}: {
  analytics: MindMapAnalytics;
  corrections?: readonly string[];
  rows: DrawingRows;
}): Promise<DrawnMindMap | null> {
  const map = await rows.find();
  const structure = mindMapStructureSchema.safeParse(map?.structure);

  if (!map || !structure.success) {
    throw new Error(`${rows.label}'s mind map has no text to draw.`);
  }

  if (map.runId !== analytics.runId || (map.imageUrl && corrections.length === 0)) {
    return null;
  }

  const { data, provenance } = await generateMindMapImage({
    analytics: toDrawingContext({ analytics, libraryOnly: map.libraryOnly }),
    corrections,
    language: map.language,
    structure: structure.data,
  });

  return { image: data.image, model: provenance.model };
}

/** Shows the picture at once and checks its words afterward. Null drawn only finishes an already-stored map. Writes nothing once runId lost the map. */
export async function showMap({
  drawn,
  rows,
  runId,
}: {
  drawn: DrawnMindMap | null;
  rows: DrawingRows;
  runId: string;
}): Promise<void> {
  const map = await rows.find();

  if (!map || map.runId !== runId) {
    return;
  }

  const status = map.keepRunning ? "running" : "completed";

  if (!drawn) {
    await rows.update({
      data: { generatedAt: map.generatedAt ?? new Date(), status },
      where: { runId },
    });

    return;
  }

  const saved = await saveMindMapImage({ image: drawn.image, ownerId: map.ownerId });

  await rows.update({
    data: {
      generatedAt: new Date(),
      imageCheckedAt: null,
      imageHeight: saved.height,
      imageModel: drawn.model,
      imageUrl: saved.url,
      imageWidth: saved.width,
      status,
      thumbnailUrl: saved.thumbnailUrl,
    },
    where: { runId },
  });
}

export type MindMapImageCheck = { imageUrl: string | null; passed: boolean; problems: string[] };

/** Runs after display and treats maps without a picture as passed. A picture that passes is marked checked. */
export async function checkMapImage({
  analytics,
  rows,
}: {
  analytics: MindMapAnalytics;
  rows: DrawingRows;
}): Promise<MindMapImageCheck> {
  const map = await rows.find();
  const structure = mindMapStructureSchema.safeParse(map?.structure);

  if (!map?.imageUrl || !structure.success) {
    return { imageUrl: null, passed: true, problems: [] };
  }

  const image = await readStoredFile({ url: map.imageUrl });

  const { data } = await checkMindMapImage({
    analytics: toDrawingContext({ analytics, libraryOnly: map.libraryOnly }),
    image,
    language: map.language,
    structure: structure.data,
    wait: map.shownAfterCheck ? "learner" : "later",
  });

  if (data.passed) {
    await rows.update({
      data: { imageCheckedAt: new Date() },
      where: { imageUrl: map.imageUrl, runId: analytics.runId },
    });
  } else {
    logInfo("[mind-maps] A mind map's picture failed its text check", {
      map: rows.label,
      problems: data.problems,
    });
  }

  return { imageUrl: map.imageUrl, passed: data.passed, problems: data.problems };
}

/** Removes only the named current image link of a map runId still owns and keeps the file for open readers. */
export async function removeMapImage({
  imageUrl,
  rows,
  runId,
}: {
  imageUrl: string;
  rows: DrawingRows;
  runId: string;
}): Promise<void> {
  await rows.update({ data: NO_IMAGE, where: { imageUrl, runId } });
}
