import { type StartedPageRequest } from "@zoonk/core/page-requests/page-request-runs";
import { getWorkflowMetadata } from "workflow";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { makeCoursePage } from "./request-course-page";
import { makeExamPage } from "./request-exam-page";
import {
  beginPageRequestStep,
  readPageOpeningsStep,
  readRequestedPageStep,
  settlePageRequestStep,
} from "./steps/page-request-steps";

type PageRequestOutcome = {
  courseId: string | null;
  status: "failed" | "missing" | "noNotice" | "ready";
};

function makePage({
  request,
  workflowRunId,
}: {
  request: StartedPageRequest;
  workflowRunId: string;
}) {
  const { country } = request;
  const context = { workflowRunId };

  return request.kind === "exam" && country
    ? makeExamPage({ context, request: { ...request, country } })
    : makeCoursePage({ context, request });
}

/** The lessons people who start from the page open on, so none of them waits for theirs. */
async function writeOpenings({ courseId, forExam }: { courseId: string; forExam: boolean }) {
  const openings = await readPageOpeningsStep(courseId);

  // One that isn't written leaves the page owed, for the daily sweep to try again.
  await settle(
    "pageOpenings",
    openings
      .flatMap(({ lessonId }) => lessonId ?? [])
      .map(async (lessonId) =>
        waitForRun(
          await startOnce(
            lessonContentWorkflow,
            [{ forExam, lessonId, wait: "later" }],
            getLessonContentHookToken(lessonId),
          ),
        ),
      ),
  );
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

  try {
    // A page that's up and still owed goes through the same steps, which write only what's missing.
    const courseId = await makePage({ request, workflowRunId: runId });

    if (!courseId) {
      await settlePageRequestStep({ ...settled, state: "noNotice" });
      return { courseId, status: "noNotice" };
    }

    await writeOpenings({ courseId, forExam: request.kind === "exam" });
    const page = await readRequestedPageStep(courseId);

    if (!page || page.missing === "page") {
      throw new Error(`The page of course ${courseId} is missing something after its run`);
    }

    const { id, missing } = page;

    await settlePageRequestStep({
      ...settled,
      courseId: id,
      owes: missing !== null,
      state: "ready",
    });

    return { courseId: id, status: "ready" };
  } catch (error) {
    // One that's up stays ready and owed, for the next sweep.
    if (request.state !== "ready") {
      await settlePageRequestStep({ ...settled, state: "failed" });
    }

    throw error;
  }
}
