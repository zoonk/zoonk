import {
  type EssayDraft,
  essaySubmissionInputSchema,
} from "@zoonk/core/exams/essays/essay-contract";
import { submitEssay } from "@zoonk/core/exams/essays/submit-essay";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A route, not a Server Action: grading takes seconds, and an action would hold up the screen's other requests. */
export const POST = appPostRoute<{ blockId: string }>(
  "essaySubmissionRoute",
  async (request, { blockId }): Promise<EssayDraft | "blockNotActive" | null> => {
    const body = essaySubmissionInputSchema.safeParse(await readJsonBody(request));

    if (!body.success) {
      await logRefusedInput("essaySubmissionRoute", body.error);
      return null;
    }

    const result = await submitEssay({ blockId, input: body.data });

    if (result.status === "blockNotActive") {
      return result.status;
    }

    return result.status === "writingGraded" ? result.draft : null;
  },
);
