import "server-only";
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
import { isLessonAsItIs, toRedrawn } from "./redrawn";
import { drawingProposalSchema } from "./schema";
import { readLessonScreens } from "./snapshot";

export function isDrawingChange(change: unknown): boolean {
  return isJsonObject(change) && change.model === "Lesson" && "setDrawing" in change;
}

function refused(problem: string): ChangeResolver {
  return () => Promise.resolve(refuse(problem));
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
        columns: { book: true, words: true },
        where: { id: drawingId },
      })
    : null;

  // One of our own Teams company's can be put on its first drawing: `lessonProblem` refuses any other nobody wrote.
  if (!lesson || (drawingId && !previous)) {
    return refused("setDrawing: this lesson or its drawing isn't there any more.");
  }

  if (lesson.before.version !== version) {
    return refused(
      `setDrawing.version: the lesson is at ${String(lesson.before.version)} now. Get it again and look at what changed.`,
    );
  }

  const { made, problems } = await remakeDrawnLesson({
    ending: previous ? endingOfLesson(drawnLessonSchema.parse(previous.words)) : "endings",
    language: lesson.language,
    parts,
    program,
    words,
  });

  if (!made) {
    return refused(problems.broken.map((problem) => `setDrawing: ${problem}`).join("\n"));
  }

  const remade = {
    ...made,
    before: lesson.before,
    previousBook: previous ? drawingBookSchema.parse(previous.book) : made.drawing.book,
    skillIds: lesson.skillIds,
  };

  if (previous && isLessonAsItIs(remade)) {
    return refused("setDrawing: this is the lesson as it is.");
  }

  const redrawn = toRedrawn(remade);

  return (tx) => resolveVersion(tx, { proposed: { id, redrawn }, scope: STAFF_SCOPE });
}
