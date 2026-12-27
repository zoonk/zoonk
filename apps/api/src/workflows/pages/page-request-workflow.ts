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

/** The page's first lesson, so its picture is a real question; the page is up without it. */
async function writeOpening({ courseId, forExam }: { courseId: string; forExam: boolean }) {
  const lessonId = await findPageOpeningStep(courseId);

  if (lessonId) {
    await waitForRun(
      await startOnce(
        lessonContentWorkflow,
        [{ forExam, lessonId, wait: "later" }],
        getLessonContentHookToken(lessonId),
      ),
    );
  }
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
    const { courseId } = request;
    await settle("pageOpening", [writeOpening({ courseId, forExam })]);
    await settlePageRequestStep({ ...settled, state: "ready" });
    return { courseId, status: "ready" };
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

    await settlePageRequestStep({ ...settled, courseId: page.id, owes: true, state: "ready" });
    await settle("pageOpening", [writeOpening({ courseId, forExam })]);
    await settlePageRequestStep({ ...settled, courseId: page.id, state: "ready" });

    return { courseId: page.id, status: "ready" };
  } catch (error) {
    await settlePageRequestStep({ ...settled, state: "failed" });
    throw error;
  }
}
