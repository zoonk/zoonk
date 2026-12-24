import "server-only";
import { type Filter, type GenerationStatus } from "@zoonk/db";

export type DrawingRow = {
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
  redrawOwedAt?: null;
  runId?: string;
  status?: GenerationStatus;
  thumbnailUrl?: string | null;
};

/** A condition on the columns a chapter map and a standalone map share. */
export type DrawingFilter = (
  row: Pick<
    Parameters<Filter<"MindMap">>[0],
    "imageUrl" | "redrawAttempts" | "redrawOwedAt" | "runId" | "status"
  >,
) => ReturnType<Filter<"MindMap">>;

/** One map's row: the chapter's map or a standalone map, so both draw through the same steps. */
export type DrawingRows = {
  find: () => Promise<DrawingRow | null>;
  /** Updates the map only where the filter still holds, so a run that lost the map writes nothing. */
  update: (args: {
    data: DrawingData;
    /** Adds one to the times the owed redraw was tried. */
    triesRedraw?: boolean;
    where: DrawingFilter;
  }) => Promise<number>;
  /** Names the map in errors and logs. */
  label: string;
};
