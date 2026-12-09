"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { type StudyBlockOpening } from "@zoonk/core/sessions/open-block-contract";
import { startStopBodySchema, startedStopSchema } from "@zoonk/core/sets/stop-action-contract";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

const ACCEPTED = 202;
const SERVER_ERROR = 500;

const writingSchema = z.object({ generationId: z.string().nullable() });

type StopStartOutcome =
  | { opening: StudyBlockOpening; status: "started" }
  /** Its content is being written, or it can't start now: what comes next says so on its own screen. */
  | { generationId: string | null; status: "notStarted" }
  | { status: "failed" };

/** Through the API, which starts writing a stop that isn't written yet. */
export async function startStopAction({
  goalId,
  ...input
}: z.infer<typeof startStopBodySchema> & { goalId: string }): Promise<StopStartOutcome> {
  const body = startStopBodySchema.safeParse(input);

  if (!body.success || !isUuid(goalId)) {
    return { status: "failed" };
  }

  const response = await postAsLearner({ body: body.data, path: `/v1/goals/${goalId}/stops` });

  if (response.status === ACCEPTED) {
    const writing = writingSchema.safeParse(response.json).data;
    return { generationId: writing?.generationId ?? null, status: "notStarted" };
  }

  if (response.status === null || response.status >= SERVER_ERROR) {
    return { status: "failed" };
  }

  const started = response.ok ? startedStopSchema.safeParse(response.json).data : null;

  return started?.status === "started"
    ? { opening: started.opening, status: "started" }
    : { generationId: null, status: "notStarted" };
}
