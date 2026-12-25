import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type GenerationStatus, type SQL, sameAs, sql } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { readStoredFile } from "../../files/read-stored-file";
import { findMapRun } from "../map-run";
import { type SavedMindMapImage, saveMindMapImage } from "./save-mind-map-image";

export type MindMapAnalytics = Pick<AiGenerationContext, "distinctId" | "goalId" | "holdId"> & {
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
  /** Set when a staff fix changed the outline and its picture must be drawn again. */
  redrawOwedAt: Date | null;
  runId: string | null;
  status: GenerationStatus;
  structure: unknown;
};

type DrawingData = {
  generatedAt?: Date;
  imageCheckedAt?: Date | null;
  imageHeight?: number | null;
  imageModel?: string | null;
  imageUrl?: string | null;
  imageWidth?: number | null;
  redrawAttempts?: SQL;
  redrawOwedAt?: null;
  runId?: string;
  status?: GenerationStatus;
  thumbnailUrl?: string | null;
};

type DrawingWhere = {
  imageUrl?: string;
  redrawAttempts?: { gte: number } | { lt: number };
  redrawOwedAt?: { isNotNull: true } | { isNull: true };
  runId: string | { eq: string } | { isNull: true };
  status?: GenerationStatus;
};

/** One map's row: the chapter's map or a standalone map, so both draw through the same steps. */
export type DrawingRows = {
  find: () => Promise<DrawingRow | null>;
  /** Updates the map only where the filter still holds, so a run that lost the map writes nothing. */
  update: (args: { data: DrawingData; where: DrawingWhere }) => Promise<number>;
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

/** A replacement can already hold the workflow token while the row still names the old run. */
export async function holdDrawing({
  id,
  kind,
  map,
  rows,
  runId,
}: {
  id: string;
  kind: "chapter" | "standalone";
  map: Pick<DrawingRow, "redrawOwedAt" | "runId" | "status"> | null;
  rows: DrawingRows;
  runId: string;
}): Promise<boolean> {
  if (map?.status !== "running" || map.redrawOwedAt) {
    return false;
  }

  if (map.runId === runId) {
    return true;
  }

  if (map.runId && (await findMapRun({ id, kind, runId: map.runId })) !== runId) {
    return false;
  }

  const claimed = await rows.update({
    data: { runId },
    where: { redrawOwedAt: { isNull: true }, runId: sameAs(map.runId), status: "running" },
  });

  return claimed === 1;
}

/** A run that fails gives its redraw up itself; this ends the redraws whose runs keep dying before they can. */
const MAX_REDRAW_ATTEMPTS = 3;

/** Claims an owed redraw for runId unless another live run owns the map, and gives it up after its last attempt. */
export async function claimRedraw({
  isRunActive,
  rows,
  runId,
}: {
  isRunActive: (runId: string) => Promise<boolean>;
  rows: DrawingRows;
  runId: string;
}): Promise<boolean> {
  const map = await rows.find();

  if (!map?.redrawOwedAt) {
    return false;
  }

  const running = map.status === "running";

  if (running && map.runId === runId) {
    return true;
  }

  if (running && map.runId && (await isRunActive(map.runId))) {
    return false;
  }

  const unowned = {
    redrawOwedAt: { isNotNull: true },
    runId: sameAs(map.runId),
    status: running ? "running" : "completed",
  } satisfies DrawingWhere;

  const claimed = await rows.update({
    data: { redrawAttempts: sql`redraw_attempts + 1`, runId, status: "running" },
    where: { ...unowned, redrawAttempts: { lt: MAX_REDRAW_ATTEMPTS } },
  });

  if (claimed > 0) {
    return true;
  }

  await rows.update({
    data: { redrawOwedAt: null, status: "completed" },
    where: { ...unowned, redrawAttempts: { gte: MAX_REDRAW_ATTEMPTS } },
  });

  return false;
}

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

export type MindMapImageCheck = {
  imageUrl: string | null;
  /** Wrong and missing words, which a redraw has to beat. */
  mistakes: number;
  passed: boolean;
  problems: string[];
};

/** A redrawn picture, stored but not on its map until its words are checked. */
export type MindMapCandidate = SavedMindMapImage & { model: string };

/** Stores a redrawn picture apart, so the map keeps the picture it shows. Null once runId lost the map. */
export async function saveCandidate({
  drawn,
  rows,
  runId,
}: {
  drawn: DrawnMindMap | null;
  rows: DrawingRows;
  runId: string;
}): Promise<MindMapCandidate | null> {
  const map = await rows.find();

  if (!drawn || !map || map.runId !== runId) {
    return null;
  }

  const saved = await saveMindMapImage({ image: drawn.image, ownerId: map.ownerId });
  return { ...saved, model: drawn.model };
}

/** Puts a checked redraw on the map in place of its picture. Writes nothing once runId lost the map. */
export async function showCandidate({
  candidate,
  rows,
  runId,
}: {
  candidate: MindMapCandidate;
  rows: DrawingRows;
  runId: string;
}): Promise<void> {
  await rows.update({
    data: {
      generatedAt: new Date(),
      imageCheckedAt: new Date(),
      imageHeight: candidate.height,
      imageModel: candidate.model,
      imageUrl: candidate.url,
      imageWidth: candidate.width,
      thumbnailUrl: candidate.thumbnailUrl,
    },
    where: { runId },
  });
}

/**
 * Checks the map's picture after display, or a redraw before it's shown, and treats a map without
 * a picture as passed. The map's own picture is marked checked when it passes.
 */
export async function checkMapImage({
  analytics,
  candidate,
  rows,
}: {
  analytics: MindMapAnalytics;
  candidate?: MindMapCandidate;
  rows: DrawingRows;
}): Promise<MindMapImageCheck> {
  const map = await rows.find();
  const structure = mindMapStructureSchema.safeParse(map?.structure);
  const imageUrl = candidate?.url ?? map?.imageUrl;

  if (!map || !imageUrl || map.runId !== analytics.runId || !structure.success) {
    return { imageUrl: null, mistakes: 0, passed: true, problems: [] };
  }

  const image = await readStoredFile({ url: imageUrl });

  const { data } = await checkMindMapImage({
    analytics: toDrawingContext({ analytics, libraryOnly: map.libraryOnly }),
    image,
    language: map.language,
    structure: structure.data,
    wait: map.shownAfterCheck ? "soon" : "later",
  });

  if (data.passed && !candidate) {
    await rows.update({
      data: { imageCheckedAt: new Date() },
      where: { imageUrl, runId: analytics.runId },
    });
  }

  if (!data.passed) {
    logInfo("[mind-maps] A mind map's picture failed its text check", {
      map: rows.label,
      problems: data.problems,
    });
  }

  return {
    imageUrl,
    mistakes: data.unknown.length + data.missing.length,
    passed: data.passed,
    problems: data.problems,
  };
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
