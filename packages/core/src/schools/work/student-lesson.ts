import "server-only";
import { z } from "zod";
import {
  type LessonStepCheckResult,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readWaitingAnswer } from "../ai/help-with-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import { takeCertificate } from "../student/own-certificates";
import { answerGivenLesson, finishLesson } from "./play-lesson";
import { seeGivenLesson, seeGivenWork, seeNextLesson } from "./see-lesson";

type GivenWork = z.output<typeof seeGivenWork.output>;
type SeenLesson = z.output<typeof seeGivenLesson.output>;

export type StudentLesson = Omit<GivenWork, "lesson" | "official"> &
  NonNullable<SeenLesson["given"]> & { assignmentId: string; learnerId: string; version: number };

/** A given lesson as its student sees it, before they press anything. */
export async function getStudentLesson({
  assignmentId,
}: {
  assignmentId: string;
}): Promise<SchoolAnswer<StudentLesson>> {
  "use cache: private";

  const work = await askSchool(seeGivenWork, { assignmentId });

  if (work.status !== "ready") {
    return work;
  }

  const { classSubjectId, courseId, lesson: given } = work.data;
  const seen = given && (await askSchool(seeGivenLesson, { assignmentId, ...given }));

  if (seen && seen.status !== "ready") {
    return seen;
  }

  return given && seen?.data.given
    ? {
        data: {
          ...seen.data.given,
          assignmentId,
          classSubjectId,
          courseId,
          learnerId: seen.data.learnerId,
          version: given.version,
        },
        status: "ready",
      }
    : { status: "notFound" };
}

/** Code answers at once. What it can't judge is kept first, then read by a model if this student's may be. */
export async function checkStudentAnswer(
  input: z.input<typeof answerGivenLesson.input>,
): Promise<
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "failed" }
  | { status: "refused" }
> {
  const answered = await changeSchool(answerGivenLesson, input);

  if (answered.status !== "ready") {
    return { status: answered.status === "signedOut" ? "failed" : "refused" };
  }

  const { outcome } = answered.data;

  if (outcome.status !== "checked") {
    return { status: "refused" };
  }

  const { result } = outcome;
  const { stepId, workId } = input;
  const { kind } = input.answer;

  const languageLine =
    !result.checked &&
    (kind === "reading" || kind === "reply" || kind === "listening" || kind === "typedAnswer");

  const read =
    result.waitsForTeacher || languageLine
      ? await readWaitingAnswer({
          practiceId: result.waitsForTeacher ? undefined : input.attemptId,
          stepId,
          workId,
        })
      : null;

  return { result: read ?? result, status: "checked" };
}

/** The end of a lesson: what they did, how far that took their class, and the subject's next lesson, or the certificate when it was the last. */
export async function finishStudentLesson({
  classSubjectId,
  courseId,
  ...input
}: z.input<typeof finishLesson.input> & { classSubjectId: string; courseId: string | null }) {
  const outcome = await changeSchool(finishLesson, input);

  if (outcome.status !== "ready" || !outcome.data.finished) {
    return { status: outcome.status === "ready" ? ("incomplete" as const) : ("failed" as const) };
  }

  const next = courseId && (await readNextLesson({ classSubjectId, courseId }));

  const given =
    courseId && !next ? await changeSchool(takeCertificate, { classSubjectId, courseId }) : null;

  return {
    certificate: given?.status === "ready" ? given.data : null,
    finished: outcome.data.finished,
    goal: outcome.data.goal,
    next: next || null,
    status: "finished" as const,
  };
}

async function readNextLesson(input: { classSubjectId: string; courseId: string }) {
  "use cache: private";

  const next = await askSchool(seeNextLesson, input);
  return next.status === "ready" ? next.data.lesson : null;
}

export const checkLessonAnswer = defineSchoolTask({
  input: answerGivenLesson.input,
  name: "checkLessonAnswer",
  output: z.object({ result: lessonStepCheckResultSchema }),
  run: async (sent) => {
    const answer = await checkStudentAnswer(sent);

    if (answer.status === "checked") {
      return { data: { result: answer.result }, status: "ready" };
    }

    return answer.status === "failed"
      ? { status: "signedOut" }
      : { reason: "notForYou", status: "refused" };
  },
});
