import "server-only";
import { type Work } from "@zoonk/db";
import { z } from "zod";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { digestSecret } from "../access/seal";
import { type RubricRow, readAssignmentContent } from "./assignment-content";
import { type FileAnswer } from "./file-answers";
import { holdWork } from "./hold-work";
import { openTry } from "./open-try";
import { openWords } from "./own-words";
import { findLatestTry, isWorkDone } from "./work-decision";
import { getWorkFileKind } from "./work-file-names";

const LAST_SEGMENT = /[^/]+$/u;

/**
 * A stored file with our signature, so nobody can name one we didn't store for this work. Its path is what's
 * saved: a private file has no address that opens by itself.
 */
export const storedFileSchema = z.strictObject({ pathname: z.string(), proof: z.string() });

export function signWorkFile({
  assignmentId,
  pathname,
}: {
  assignmentId: string;
  pathname: string;
}): string {
  return digestSecret(`work:${assignmentId}:${pathname}`);
}

export function checkFile({
  assignmentId,
  file,
}: {
  assignmentId: string;
  file: z.infer<typeof storedFileSchema>;
}): string {
  const { pathname, proof } = file;
  return proof === signWorkFile({ assignmentId, pathname }) ? pathname : refuse("notOurs");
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

export const shownFileSchema = z.object({
  kind: z.enum(["file", "photo", "voice"]),
  name: z.string(),
});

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
  title: string;
} | null> {
  const { content, kind, title } = await db.assignment.findUniqueOrThrow({
    where: { id: assignmentId },
  });

  if (kind === "writing") {
    const { prompt, rubric } = readAssignmentContent({ content, kind });
    // On a screen, or on paper with a photo of the page.
    return { accepts: ["text", "photo"], prompt, rubric, title: title ?? "" };
  }

  if (kind === "file") {
    return { ...readAssignmentContent({ content, kind }), rubric: null, title: title ?? "" };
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
  const tries = await db.work.findMany({ where: { assignmentId, enrollmentId: student.id } });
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
    ? db.work.update({ data: { fileUrls: latest.fileUrls, words: latest.words }, where: { id } })
    : held.work;
}
