import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { type HeardPiece } from "@zoonk/core/schools/reading/hear-piece";
import { type finishReading, type startReading } from "@zoonk/core/schools/reading/read-aloud";
import { type switchSigning } from "@zoonk/core/schools/signing/switch-signing";
import { type takeCertificate } from "@zoonk/core/schools/student/own-certificates";
import { type pickBuddy } from "@zoonk/core/schools/student/pick-buddy";
import {
  type answerTest,
  type beatTest,
  type handInTest,
  type startTest,
} from "@zoonk/core/schools/tests/take-test";
import {
  type handIn,
  type keepDraft,
  type removeWorkFile,
  type takeBackHandIn,
} from "@zoonk/core/schools/work/hand-in";
import { type ShownWorkFile } from "@zoonk/core/schools/work/hand-in-task";
import {
  type answerPractice,
  type finishPractice,
  type startPractice,
} from "@zoonk/core/schools/work/practice";
import { type PhotoWords } from "@zoonk/core/schools/writing/read-photo";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type z } from "zod";
import { fitFile } from "../fit-file";

type Changes = {
  answerPractice: typeof answerPractice;
  answerTest: typeof answerTest;
  beatTest: typeof beatTest;
  finishPractice: typeof finishPractice;
  finishReading: typeof finishReading;
  handIn: typeof handIn;
  handInTest: typeof handInTest;
  keepDraft: typeof keepDraft;
  pickBuddy: typeof pickBuddy;
  removeWorkFile: typeof removeWorkFile;
  startPractice: typeof startPractice;
  startReading: typeof startReading;
  startTest: typeof startTest;
  switchSigning: typeof switchSigning;
  takeBackHandIn: typeof takeBackHandIn;
  takeCertificate: typeof takeCertificate;
};

/**
 * Changes a student's own work. Null when it didn't get through, which a screen can send again. The pages
 * that show it are read again once they're back on screen.
 */
export function changeOwnWork<Name extends keyof Changes>(
  name: Name,
  body: z.input<Changes[Name]["input"]>,
  { keepalive }: { keepalive?: boolean } = {},
): Promise<SchoolAnswer<z.output<Changes[Name]["output"]>> | null> {
  return noteAppWrite(postToApp({ body, keepalive, path: `/api/student-work/${name}` }));
}

type Stored =
  | SchoolAnswer<{ files: ShownWorkFile[]; workId: string }>
  | { status: "tooBig" | "unreadable" };

/** `enrollmentId` only for a teacher who hands it in for a student. */
export async function sendWorkFile({
  assignmentId,
  enrollmentId,
  file,
}: {
  assignmentId: string;
  enrollmentId?: string;
  file: File;
}): Promise<Stored | null> {
  const fitted = await fitFile(file);

  if (!fitted) {
    return { status: "tooBig" };
  }

  const body = new FormData();
  body.set("assignment", assignmentId);
  body.set("file", fitted);

  if (enrollmentId) {
    body.set("enrollment", enrollmentId);
  }

  return noteAppWrite(postToApp<Stored>({ body, path: "/api/work-files/new" }));
}

/** A few seconds of a voice. Null when it didn't get through, and it can be sent again. */
export function sendPiece({
  attemptId,
  audio,
  number,
  workId,
}: {
  attemptId: string;
  audio: Blob;
  number: number;
  workId: string;
}): Promise<HeardPiece | null> {
  const body = new FormData();
  body.set("attempt", attemptId);
  body.set("audio", audio);
  body.set("number", String(number));
  body.set("work", workId);
  return postToApp<HeardPiece>({ body, path: "/api/student-voice" });
}

/** The words on a photo of their page. Null when it stays a photo, for the teacher to read. */
export async function readPhotoText(photo: { name: string; workId: string }): Promise<PhotoWords> {
  const answer = await postToApp<PhotoWords>({ body: photo, path: "/api/photo-text" });
  return answer ?? { status: "none" };
}
