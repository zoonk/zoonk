import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { endingOfLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { drawingBookSchema } from "../../../library/drawings/drawing-contract";
import { drawingOfScreens } from "../../../library/drawings/drawing-of-screens";
import { remakeDrawnLesson } from "../../../library/drawings/remake-drawn-lesson";
import { STAFF_SCOPE } from "../../_utils/fix-scope";
import { type ChangeResolver } from "../../_utils/prepare-content-fix";
import { refuse } from "../../_utils/resolved-change";
import { describeIssues } from "../fix-handler";
import { resolveVersion } from "./handler";
import { toRedrawn } from "./redrawn";
import { drawingProposalSchema } from "./schema";
import { readLessonScreens } from "./snapshot";

export function isDrawingChange(change: unknown): boolean {
  return isJsonObject(change) && change.model === "Lesson" && "setDrawing" in change;
}

function refused(problem: string): ChangeResolver {
  return () => Promise.resolve(refuse(problem));
}

function isSameParts(one: unknown, other: DrawingParts | null): boolean {
  return isDeepStrictEqual(one ?? null, other);
}

/**
 * Runs what a staff person sent in the sandbox a model's program gets, before any transaction opens,
 * and makes the lesson's next version of it. Nothing they say about it is believed: what's stored is
 * what came out here.
 */
export async function makeDrawingChange(change: unknown): Promise<ChangeResolver> {
  const parsed = drawingProposalSchema.safeParse(change);

  if (!parsed.success) {
    return refused(`Lesson setDrawing: ${describeIssues(parsed.error)}`);
  }

  const { id, setDrawing } = parsed.data;
  const { parts, program, version, words } = setDrawing;
  const lesson = await readLessonScreens(db, id);
  const drawingId = lesson && drawingOfScreens(lesson.before.screens);

  const previous = drawingId
    ? await db.query.lessonDrawings.findFirst({
        columns: { book: true, parts: true, program: true, words: true },
        where: { id: drawingId },
      })
    : null;

  if (!lesson || !previous) {
    return refused("setDrawing: this lesson isn't written on a drawing.");
  }

  if (lesson.before.version !== version) {
    return refused(
      `setDrawing.version: the lesson is at ${String(lesson.before.version)} now. Get it again and look at what changed.`,
    );
  }

  const stored = drawnLessonSchema.parse(previous.words);

  if (
    previous.program === program &&
    isSameParts(previous.parts, parts) &&
    isDeepStrictEqual(drawnLessonSchema.safeParse(words).data, stored)
  ) {
    return refused("setDrawing: this is the lesson as it is.");
  }

  const { made, problems } = await remakeDrawnLesson({
    ending: endingOfLesson(stored),
    language: lesson.language,
    parts,
    program,
    words,
  });

  if (!made) {
    return refused(problems.broken.map((problem) => `setDrawing: ${problem}`).join("\n"));
  }

  const redrawn = toRedrawn({
    ...made,
    before: lesson.before,
    previousBook: drawingBookSchema.parse(previous.book),
  });

  return (tx) => resolveVersion(tx, { proposed: { id, redrawn }, scope: STAFF_SCOPE });
}
