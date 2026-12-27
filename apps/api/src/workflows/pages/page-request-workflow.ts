import { type PageRequest } from "@zoonk/db";
import { getWorkflowMetadata } from "workflow";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { makeCoursePage } from "./request-course-page";
import { makeExamPage } from "./request-exam-page";
import {
  beginPageRequestStep,
  findPageOpeningStep,
  readRequestedPageStep,
  settlePageRequestStep,
} from "./steps/page-request-steps";

type PageRequestOutcome = {
  courseId: string | null;
  status: "failed" | "missing" | "noNotice" | "ready";
};

function makePage({ request, workflowRunId }: { request: PageRequest; workflowRunId: string }) {
  const { country } = request;
  const context = { workflowRunId };

  return request.kind === "exam" && country
    ? makeExamPage({ context, request: { ...request, country } })
    : makeCoursePage({ context, request });
}

/** The page's first lesson, so its picture is a real question; whether nothing is left to write. */
async function writeOpening({ courseId, forExam }: { courseId: string; forExam: boolean }) {
  const lessonId = await findPageOpeningStep(courseId);

  return (
    !lessonId ||
    waitForRun(
      await startOnce(
        lessonContentWorkflow,
        [{ forExam, lessonId, wait: "later" }],
        getLessonContentHookToken(lessonId),
      ),
    )
  );
}

/** The page is up without its first lesson, so it stays owed to the daily sweep until that's written. */
async function finishPage({
  courseId,
  forExam,
  settled,
}: {
  courseId: string;
  forExam: boolean;
  settled: { requestId: string; runId: string };
}): Promise<PageRequestOutcome> {
  await settlePageRequestStep({ ...settled, courseId, owes: true, state: "ready" });
  const [opening] = await settle("pageOpening", [writeOpening({ courseId, forExam })]);

  if (opening.status === "fulfilled" && opening.value) {
    await settlePageRequestStep({ ...settled, courseId, state: "ready" });
  }

  return { courseId, status: "ready" };
}

export async function pageRequestWorkflow({
  requestId,
}: {
  requestId: string;
}): Promise<PageRequestOutcome> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  const request = await beginPageRequestStep({ requestId, runId });

  if (!request) {
    return { courseId: null, status: "missing" };
  }

  const settled = { requestId, runId };
  const forExam = request.kind === "exam";

  // The page is up and an earlier run died writing its first lesson.
  if (request.state === "ready" && request.courseId) {
    return finishPage({ courseId: request.courseId, forExam, settled });
  }

  try {
    const courseId = await makePage({ request, workflowRunId: runId });

    if (!courseId) {
      await settlePageRequestStep({ ...settled, state: "noNotice" });
      return { courseId, status: "noNotice" };
    }

    const page = await readRequestedPageStep(courseId);

    if (!page?.complete) {
      throw new Error(`The page of course ${courseId} is missing something after its run`);
    }

    return await finishPage({ courseId: page.id, forExam, settled });
  } catch (error) {
    await settlePageRequestStep({ ...settled, state: "failed" });
    throw error;
  }
}
