"use server";

import {
  type FocusTestSummary,
  focusTestControlsInputSchema,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { updateFocusTest } from "@zoonk/core/learner/placement/update-focus-test";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { isUuid } from "@zoonk/utils/uuid";

/**
 * The learner's switch for an exam goal's Focus test: Today's suggestion of it. Resolves the test
 * as it stands after the switch, or null when it wasn't saved.
 */
export async function updateFocusTestAction(
  goalId: string,
  input: unknown,
): Promise<FocusTestSummary | null> {
  const parsed = focusTestControlsInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("updateFocusTestAction", parsed.error);
    return null;
  }

  const result = await updateFocusTest({ goalId, input: parsed.data });

  return result.status === "ready" ? result.focusTest : null;
}
