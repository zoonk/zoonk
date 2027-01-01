import "server-only";
import { randomUUID } from "node:crypto";
import { type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { type Work, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type TextToReadFirst } from "../writing/text-to-read-first";
import { type RubricRow, readAssignmentContent } from "./assignment-content";
import { type FileAnswer } from "./file-answers";
import { holdWork } from "./hold-work";
import { openTry } from "./open-try";
import { openWords } from "./own-words";
import { findLatestTry, isWorkDone } from "./work-decision";
import { MOST_FILES, type WorkFileEnding, getWorkFileKind } from "./work-file-names";

const LAST_SEGMENT = /[^/]+$/u;

/** Whose folder a file for this work goes in: the school's own, and the work's. */
export function getWorkFolder({
  assignmentId,
  schoolId,
}: {
  assignmentId: string;
  schoolId: string;
}): string {
  return `schools/${schoolId}/work/${assignmentId}`;
}

/**
 * Names one more file on a try that's held, before anything is stored, so what can't be handed in never is.
 * Whoever may hand in anything may hand in a photo or a recording too.
 */
export function claimFile({
  accepts,
  ending,
  schoolId,
  work: { assignmentId, fileUrls },
}: {
  accepts: readonly FileAnswer[];
  ending: WorkFileEnding;
  schoolId: string;
  work: Pick<Work, "assignmentId" | "fileUrls">;
}): z.output<typeof claimedFileSchema> {
  const name = `${randomUUID()}.${ending}`;

  if (!accepts.includes(getWorkFileKind(name)) && !accepts.includes("file")) {
    return refuse("otherKind");
  }

  return fileUrls.length < MOST_FILES
    ? { pathname: `${getWorkFolder({ assignmentId, schoolId })}/${name}`, schoolId }
    : refuse("tooManyFiles");
}

export function getWorkFileName(pathname: string): string {
  return LAST_SEGMENT.exec(pathname)?.[0] ?? "";
}

export function toShownFiles({ fileUrls }: Pick<Work, "fileUrls">) {
  return fileUrls.map((pathname) => {
    const name = getWorkFileName(pathname);
    return { kind: getWorkFileKind(name), name };
  });
}

export const shownFileSchema = z
  .object({ kind: z.enum(["file", "photo", "voice"]), name: z.string() })
  .meta({ id: "WorkFile" });

/** Where a file that was just named goes. */
export const claimedFileSchema = z.object({ pathname: z.string(), schoolId: z.string() });

export type ShownWorkFile = z.output<typeof shownFileSchema>;

export function readWorkText({ words }: Pick<Work, "words">): string {
  return words ? (openWords(words)[0] ?? "") : "";
}

/** What was asked for, when it's something a student hands in. */
export async function readHandInTask(
  db: SchoolsDb,
  assignmentId: string,
): Promise<{
  accepts: FileAnswer[];
  prompt: string;
  /** What a text is read for. Null for something that isn't one. */
  rubric: RubricRow[] | null;
  /** Null for a text of any kind, and for something that isn't one. */
  textKind: WritingKind | null;
  /** What to read before they start. */
  texts: TextToReadFirst[];
  title: string;
} | null> {
  const { content, kind, title } = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );

  if (kind === "writing") {
    const { prompt, rubric, textKind, texts } = readAssignmentContent({ content, kind });

    // Its teacher's own check of how each child writes. Nobody hands anything in.
    if (rubric.some(({ stages }) => stages)) {
      return null;
    }

    // On a screen, or on paper with a photo of the page.
    return { accepts: ["text", "photo"], prompt, rubric, textKind, texts, title: title ?? "" };
  }

  if (kind === "file") {
    const asked = readAssignmentContent({ content, kind });
    return { ...asked, rubric: null, textKind: null, title: title ?? "" };
  }

  return null;
}

export type HandInStudent = Parameters<typeof openTry>[0]["student"];

/**
 * The try they're putting things in. Another one starts from what they handed in before, so they mend it
 * instead of doing it again. Refused while the teacher has it, and once it's checked.
 */
export async function holdOpenHandIn({
  assignmentId,
  db,
  now,
  student,
}: {
  assignmentId: string;
  db: SchoolsDb;
  now: Date;
  student: HandInStudent;
}): Promise<Work> {
  const tries = await db.query.works.findMany({
    where: { assignmentId, enrollmentId: student.id },
  });

  const latest = findLatestTry(tries);

  if (latest?.state === "handedIn" || isWorkDone(tries)) {
    return refuse("handedIn");
  }

  const id = await openTry({ assignmentId, db, now, student });
  const held = await holdWork(db, id);

  if (held?.work.state !== "started") {
    return refuse("handedIn");
  }

  return latest && latest.id !== id
    ? db
        .update(tables.works)
        .set({ fileUrls: latest.fileUrls, words: latest.words })
        .where(eq(tables.works.id, id))
        .returning()
        .then(foundRow)
    : held.work;
}

/**
 * The same, or what they handed in and nobody has read yet: that's still theirs to change, and a press whose
 * answer never reached them is pressed again.
 */
export async function holdHandIn(asked: Parameters<typeof holdOpenHandIn>[0]): Promise<Work> {
  const { assignmentId, db, student } = asked;

  const tries = await db.query.works.findMany({
    where: { assignmentId, enrollmentId: student.id },
  });

  const latest = findLatestTry(tries);
  const held = latest?.state === "handedIn" ? await holdWork(db, latest.id) : null;
  return held?.work.state === "handedIn" ? held.work : holdOpenHandIn(asked);
}
