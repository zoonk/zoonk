import { confirmLessonWriter, followRun } from "../../apps/main/e2e/generation-run.ts";
import { personaRunId } from "../../packages/core/src/seed/persona-run-id.ts";
import { type Steps } from "./record.mts";

const PATH_PATTERN =
  /^\/(?:[a-z]{2}(?:-[a-zA-Z]{2})?\/)?(?<screen>learn|start)\/(?<id>[a-f\d-]{36})$/u;

const FIRST_STEP_AGE_MS = 16_000;
const RUNNING_STEP_AGE_MS = 10_000;
const WAIT_VISIBLE_TIMEOUT_MS = 20_000;

export function capturePersonaWait(path: string): Steps {
  const { id, screen } = PATH_PATTERN.exec(path)?.groups ?? {};

  if (!id || !screen) {
    throw new Error(
      "--wait needs the /start/<goalId> or /learn/<lessonId> path printed by dev:persona.",
    );
  }

  return async ({ page, shot }) => {
    const lesson = screen === "learn";
    const runId = personaRunId(id);
    const now = Date.now();

    const [first, second] = lesson
      ? ["planLesson", "writeLesson"]
      : ["understandGoal", "buildSkillGraph"];

    await Promise.all([
      followRun({
        events: [
          { at: now - FIRST_STEP_AGE_MS, entityId: id, status: "started", step: first },
          { at: now - RUNNING_STEP_AGE_MS, entityId: id, status: "completed", step: first },
          { at: now - RUNNING_STEP_AGE_MS, entityId: id, status: "started", step: second },
        ],
        page,
        runId,
      }),
      lesson && confirmLessonWriter({ lessonId: id, page, runId }),
    ]);

    await page.goto(path);

    await page
      .locator(
        '[data-slot="generation-timeline-step"][data-status="active"] [data-slot="generation-timeline-step-time"]',
      )
      .waitFor({ timeout: WAIT_VISIBLE_TIMEOUT_MS });

    await shot(lesson ? "Lesson being written" : "Plan being built", { settle: false });
  };
}
