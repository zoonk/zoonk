import "server-only";
import { endingOfLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { db } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyEditor, getCompanyEditor } from "../../companies/get-company-editor";
import { type ChangeResolver } from "../../content-fixes/_utils/prepare-content-fix";
import { resolveVersion } from "../../content-fixes/handlers/lesson-screens/handler";
import {
  type Redrawn,
  isLessonAsItIs,
  toRedrawn,
} from "../../content-fixes/handlers/lesson-screens/redrawn";
import { drawingPartsSchema } from "../../content-fixes/handlers/lesson-screens/schema";
import { readLessonScreens } from "../../content-fixes/handlers/lesson-screens/snapshot";
import { drawingBookSchema } from "../../library/drawings/drawing-contract";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { listBookWords } from "../../library/drawings/drawing-words";
import { editDrawnWords, listDrawnLines } from "../../library/drawings/drawn-lines";
import { findNumbersLeft } from "../../library/drawings/numbers-on-picture";
import { remakeDrawnLesson } from "../../library/drawings/remake-drawn-lesson";
import { findCrossed } from "../../library/drawings/word-room";
import { authorScope } from "../changes/_utils/change-scope";
import {
  type Submission,
  type SubmitRefusal,
  submitChanges,
} from "../changes/_utils/submit-changes";
import { toPublishAnswer } from "../changes/publish-answer";
import { publishSubmission } from "../changes/publish-brand-changes";
import { type DrawnAnswer, drawnEditsSchema } from "./drawn-edits-contract";

/** As much of a word as the ruler quotes when it doesn't fit. */
const QUOTED = 12;

async function readDrawnLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) {
  const isTheirs =
    (await db.query.lessons.findFirst({
      columns: { id: true },
      where: { id: lessonId, organizationId, ownerId: { isNull: true } },
    })) !== undefined;

  const lesson = isTheirs ? await readLessonScreens(db, lessonId) : null;
  const drawingId = lesson && drawingOfScreens(lesson.before.screens);

  const drawing = drawingId
    ? await db.query.lessonDrawings.findFirst({ where: { id: drawingId } })
    : undefined;

  return lesson && drawing ? { drawing, lesson } : null;
}

type Edits = z.output<typeof drawnEditsSchema>;

/** What stops a change before there's one. */
type Stopped = Exclude<DrawnAnswer, { batchId: string }>;

type Read = NonNullable<Awaited<ReturnType<typeof readDrawnLesson>>>;

type Remade =
  | { redrawn: Redrawn; status: "made" }
  | Extract<DrawnAnswer, { status: "numberLeft" | "tooLong" }>
  | { status: "changed" | "invalid" };

/** The lesson's next version, or what stops it, in the order somebody can do something about it. */
async function remake(
  { drawing, lesson: { before, language } }: Read,
  edits: Edits,
): Promise<Remade> {
  const words = drawnLessonSchema.parse(drawing.words);
  const book = drawingBookSchema.parse(drawing.book);
  const { map, screens } = listDrawnLines(words);
  const lines = [...map, ...screens.flatMap((screen) => screen.lines)];

  const left = findNumbersLeft({
    before: new Map(lines.map(({ at, text }) => [at, text])),
    edits,
    shown: listBookWords(book),
  });

  if (left.length > 0) {
    return { left, status: "numberLeft" };
  }

  const edited = editDrawnWords(words, edits);

  if (!edited) {
    return { status: "invalid" };
  }

  const { made, problems } = await remakeDrawnLesson({
    ending: endingOfLesson(words),
    language,
    parts: drawingPartsSchema.nullable().parse(drawing.parts),
    program: drawing.program,
    words: edited,
  });

  const ruled = [
    ...problems.broken,
    ...problems.found,
    ...(made ? findCrossed({ before: book, now: made.drawing.book }) : []),
  ];

  const unfit = Object.values(edits.onPicture).filter((text) =>
    ruled.some((problem) => problem.includes(`“${text.slice(0, QUOTED)}`)),
  );

  if (unfit.length > 0) {
    return { status: "tooLong", words: unfit };
  }

  if (!made) {
    return { status: "invalid" };
  }

  const remade = { ...made, before, previousBook: book };

  return isLessonAsItIs(remade)
    ? { status: "changed" }
    : { redrawn: toRedrawn(remade), status: "made" };
}

/** Whatever this press made the first time is what `requestKey` finds, so nothing is drawn for it again. */
async function toSubmission(
  editor: CompanyEditor,
  edits: Edits,
  reason = "",
): Promise<Stopped | Submission> {
  const { lessonId, requestKey, version } = edits;
  const { organizationId } = editor;
  const isAgain = await db.query.contentFixes.findFirst({ where: { organizationId, requestKey } });

  if (isAgain) {
    return { proposals: [], requestKey };
  }

  const read = await readDrawnLesson({ lessonId, organizationId });

  if (!read) {
    return { status: "invalid" };
  }

  if (read.lesson.before.version !== version) {
    return { status: "changed" };
  }

  const remade = await remake(read, edits);

  if (remade.status !== "made") {
    return remade;
  }

  const proposed = { id: lessonId, redrawn: remade.redrawn };

  const change: ChangeResolver = (tx) =>
    resolveVersion(tx, { proposed, scope: authorScope(editor) });

  return { proposals: [{ changes: [change], reason }], requestKey };
}

async function publishEdits(editor: CompanyEditor, edits: Edits): Promise<DrawnAnswer> {
  const { organizationId } = editor;
  const submission = await toSubmission(editor, edits);

  return "status" in submission
    ? submission
    : toPublishAnswer(await publishSubmission({ organizationId, submission }));
}

/**
 * Makes a lesson again from the words somebody changed on it, under its picture and on the picture itself. No model is
 * called: the same drawing is laid out with the new words, past every check a new lesson passes, so whoever runs this
 * needs the browser (`DRAWING_FILES`). It's one change, which anybody who writes there can undo.
 */
export async function publishDrawnLesson({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<DrawnAnswer> {
  const editor = await getCompanyEditor({ needsPlan: true, organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = drawnEditsSchema.safeParse(input);
  return parsed.success ? publishEdits(editor, parsed.data) : { status: "invalid" };
}

/** The same lesson made again for a company's own AI, which `runBrandCapability` checked: it waits for a person. */
export async function proposeDrawnLesson(
  editor: CompanyEditor,
  { reason, ...edits }: Edits & { reason: string },
): Promise<Stopped | SubmitRefusal | { batchId: string; status: "stored" }> {
  const submission = await toSubmission(editor, edits, reason);
  return "status" in submission ? submission : submitChanges(editor, submission);
}
