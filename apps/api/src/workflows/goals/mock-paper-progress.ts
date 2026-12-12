import {
  MOCK_PAPER_READY_STEP,
  type MockPaperStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { claimRunToken } from "../_shared/run-token";
import { progressStep } from "../_shared/stream-status";

type PaperStep = Exclude<MockPaperStepName, "mockPaperReady">;

export function getMockPaperToken({ goalId, paper }: { goalId: string; paper: string }): string {
  return `mock-paper:${goalId}:${paper}`;
}

export async function openMockPaperProgress({ goalId, paper }: { goalId: string; paper: string }) {
  const namespace = getMockPaperToken({ goalId, paper });
  const writer = await claimRunToken(namespace);
  const progress = progressStep<MockPaperStepName | typeof WORKFLOW_ERROR_STEP>;
  let ended = writer.conflict !== null;

  return {
    async end(outcome: "short" | "written"): Promise<void> {
      if (ended) {
        return;
      }

      await progress(
        outcome === "written"
          ? { status: "completed", step: MOCK_PAPER_READY_STEP }
          : { reason: "aiGenerationFailed", status: "error", step: WORKFLOW_ERROR_STEP },
        { last: true, namespace },
      );

      ended = true;
      writer[Symbol.dispose]();
    },

    // The next phase advances the bar. Only a successful recount can complete the last one.
    async start(step: PaperStep): Promise<void> {
      if (!ended) {
        await progress({ status: "started", step }, { namespace });
      }
    },
  };
}
