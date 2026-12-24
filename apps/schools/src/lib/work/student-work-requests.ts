import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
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
import { shrinkPhoto } from "@zoonk/learner-web/lib/goals/shrink-photo";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type z } from "zod";

type Changes = {
  answerPractice: typeof answerPractice;
  answerTest: typeof answerTest;
  beatTest: typeof beatTest;
  finishPractice: typeof finishPractice;
  handIn: typeof handIn;
  handInTest: typeof handInTest;
  keepDraft: typeof keepDraft;
  removeWorkFile: typeof removeWorkFile;
  startPractice: typeof startPractice;
  startTest: typeof startTest;
  takeBackHandIn: typeof takeBackHandIn;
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
  const body = new FormData();
  body.set("assignment", assignmentId);
  body.set("file", await shrinkPhoto(file));

  if (enrollmentId) {
    body.set("enrollment", enrollmentId);
  }

  return noteAppWrite(postToApp<Stored>({ body, path: "/api/work-files/new" }));
}
