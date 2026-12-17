import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { listSampleOpenings } from "../catalog/sample-lessons";
import {
  type LessonGenerationState,
  getLessonGenerationStates,
} from "../library/generation/lesson-generation-state";
import { getRepairActor } from "./_utils/repair-actor";

/**
 * Production's lesson writing from 2026-12-03 to 12-17 cost $60.17 over 100 lessons: planning,
 * writing, fixing, checking and pictures.
 */
const OPENING_COST_USD = 0.6;

type OpeningState = "written" | "writing" | "toWrite";

type ShelfRow = {
  course: string;
  kind: "language" | "exam" | "learn";
  lesson: string;
  lessonId: string;
  state: OpeningState;
};

type Shelf = { language: string; rows: ShelfRow[] };

type Writing = { forExam: boolean; lessonId: string };

/** Whether the run writing a lesson still is: an ended writer leaves its claim to the next start. */
type WriterActivity = (runId: string) => Promise<"alive" | "ended" | "unknown">;

export type SampleOpeningsRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | { lessonIds: string[]; shelves: Shelf[]; status: "notPreviewed" }
  | { estimatedCostUsd: number; shelves: Shelf[]; status: "preview"; toWrite: string[] }
  | { shelves: Shelf[]; skipped: string[]; status: "start"; writing: Writing[] };

async function toState(
  state: LessonGenerationState | undefined,
  writerActivity: WriterActivity,
): Promise<OpeningState> {
  if (state?.status === "ready") {
    return "written";
  }

  if (state?.status !== "generating") {
    return "toWrite";
  }

  return (await writerActivity(state.runId)) === "ended" ? "toWrite" : "writing";
}

async function readShelves(
  languages: readonly string[],
  writerActivity: WriterActivity,
): Promise<Shelf[]> {
  const openings = await Promise.all(
    languages.map(async (language) => ({ language, openings: await listSampleOpenings(language) })),
  );

  const lessonIds = openings.flatMap((shelf) => shelf.openings.map(({ lesson }) => lesson.id));
  const states = await getLessonGenerationStates(lessonIds);

  const shown = new Map(
    await Promise.all(
      [...new Set(lessonIds)].map(
        async (id) => [id, await toState(states.get(id), writerActivity)] as const,
      ),
    ),
  );

  return openings.map(({ language, openings: rows }) => ({
    language,
    rows: rows.map(({ course, kind, lesson }) => ({
      course: course.title,
      kind,
      lesson: lesson.title,
      lessonId: lesson.id,
      state: shown.get(lesson.id) ?? "toWrite",
    })),
  }));
}

/**
 * The lessons to try show only written openings, so a language whose most followed courses aren't
 * written yet shows fewer. A preview lists, per app language, what the shelf would show once every
 * outlined opening on it is written, and the ones still to write. Applying writes only the
 * `lessonIds` named, which must be ones the preview lists: a lesson already written or being
 * written is skipped, so running it twice writes nothing more. One whose writer ended without
 * finishing is to write again, and its new run takes the claim over as any start does.
 */
export async function writeSampleOpenings({
  apply,
  languages = SUPPORTED_LOCALES,
  lessonIds = [],
  writerActivity,
}: {
  apply: boolean;
  languages?: readonly string[];
  lessonIds?: readonly string[];
  writerActivity: WriterActivity;
}): Promise<SampleOpeningsRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.sample-openings",
    target: { lessonIds },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const shelves = await readShelves(languages, writerActivity);
  const rows = new Map(shelves.flatMap((shelf) => shelf.rows.map((row) => [row.lessonId, row])));
  const toWrite = [...rows.values()].filter((row) => row.state === "toWrite");

  if (!apply) {
    audit({ status: "preview", toWrite: toWrite.length });

    return {
      estimatedCostUsd: Math.round(toWrite.length * OPENING_COST_USD * 100) / 100,
      shelves,
      status: "preview",
      toWrite: toWrite.map(({ lessonId }) => lessonId),
    };
  }

  const unknown = lessonIds.filter((lessonId) => !rows.has(lessonId));

  if (unknown.length > 0) {
    audit({ status: "notPreviewed", unknown });
    return { lessonIds: unknown, shelves, status: "notPreviewed" };
  }

  const named = new Set(lessonIds);
  const writing = toWrite.filter(({ lessonId }) => named.has(lessonId));
  const skipped = lessonIds.filter((lessonId) => rows.get(lessonId)?.state !== "toWrite");

  audit({ skipped, status: "start", writing: writing.map(({ lessonId }) => lessonId) });

  return {
    shelves,
    skipped,
    status: "start",
    writing: writing.map(({ kind, lessonId }) => ({ forExam: kind === "exam", lessonId })),
  };
}
