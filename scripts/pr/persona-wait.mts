import { followRun } from "../../apps/main/e2e/generation-run.ts";
import { personaRunId } from "../../packages/core/src/seed/persona-run-id.ts";
import { type Steps } from "./record.mts";

const PATH_PATTERN = /^\/(?:[a-z]{2}(?:-[a-zA-Z]{2})?\/)?start\/(?<id>[a-f\d-]{36})$/u;

const FIRST_STEP_AGE_MS = 16_000;
const RUNNING_STEP_AGE_MS = 10_000;
const WAIT_VISIBLE_TIMEOUT_MS = 20_000;

export function capturePersonaWait(path: string): Steps {
  const id = PATH_PATTERN.exec(path)?.groups?.id;

  if (!id) {
    throw new Error(
      "--wait needs the /start/<goalId> path printed by dev:persona --state plan-building. A lesson being written is a real run: capture its /learn path without --wait.",
    );
  }

  return async ({ page, shot }) => {
    const now = Date.now();

    await followRun({
      events: [
        { at: now - FIRST_STEP_AGE_MS, entityId: id, status: "started", step: "understandGoal" },
        {
          at: now - RUNNING_STEP_AGE_MS,
          entityId: id,
          status: "completed",
          step: "understandGoal",
        },
        { at: now - RUNNING_STEP_AGE_MS, entityId: id, status: "started", step: "buildSkillGraph" },
      ],
      page,
      runId: personaRunId(id),
    });

    await page.goto(path);

    // The ring's filled part is drawn once the replayed run arrives.
    await page
      .locator('[data-slot="guide-step"][data-state="current"] [data-slot="progress-ring"] circle')
      .nth(1)
      .waitFor({ timeout: WAIT_VISIBLE_TIMEOUT_MS });

    await shot("Plan being built", { settle: false });
  };
}
