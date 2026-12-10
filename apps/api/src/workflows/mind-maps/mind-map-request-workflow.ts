import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { type MindMapAdmission } from "@zoonk/core/mind-maps/standalone-map-admission";
import { type MindMapRequestFacts } from "@zoonk/core/mind-maps/standalone-map-requests";
import { getWorkflowMetadata } from "workflow";
import { startOnce } from "../_shared/run-token";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import {
  getStandaloneMindMapToken,
  standaloneMindMapWorkflow,
} from "./standalone-mind-map-workflow";
import {
  admitMindMapRequestStep,
  adoptChapterMindMapStep,
  failMindMapRequestStep,
  loadMindMapRequestStep,
  matchMindMapRequestStep,
  readMindMapRequestStep,
} from "./steps/standalone-mind-map-steps";

export type MindMapRequestInput = { learnerMapId: string };

export function getMindMapRequestToken(learnerMapId: string): string {
  return `mind-map-request:${learnerMapId}`;
}

type RequestRun = {
  analytics: { distinctId: string; runId: string };
  request: MindMapRequestFacts;
};

/** A topic is matched with maps already made: an existing map or a public chapter's is free. */
async function admitTopic({
  analytics,
  reading,
  request,
}: RequestRun & { reading: MindMapRequestReading }): Promise<MindMapAdmission> {
  const match = await matchMindMapRequestStep({ analytics, language: request.language, reading });

  if (match.kind === "map") {
    return admitMindMapRequestStep({ request, target: { kind: "existing", mindMapId: match.id } });
  }

  const adopted =
    match.kind === "chapter"
      ? await adoptChapterMindMapStep({ chapterId: match.id, language: request.language, reading })
      : null;

  if (adopted) {
    return admitMindMapRequestStep({ request, target: { kind: "existing", mindMapId: adopted } });
  }

  const nearMapIds = match.kind === "none" ? match.nearMapIds : [];
  return admitMindMapRequestStep({ request, target: { kind: "public", nearMapIds, reading } });
}

/** Typed words: one call reads them, then the map is found, copied or admitted for drawing. */
async function admitWords(run: RequestRun): Promise<MindMapAdmission | null> {
  const reading = await readMindMapRequestStep(run);

  if (reading.scope === "refused") {
    return null;
  }

  return reading.scope === "topic"
    ? admitTopic({ ...run, reading })
    : admitMindMapRequestStep({ request: run.request, target: { kind: "private", reading } });
}

async function drawMap({
  distinctId,
  mindMapId,
}: {
  distinctId: string;
  mindMapId: string;
}): Promise<void> {
  await startOnce(
    standaloneMindMapWorkflow,
    [{ analytics: { distinctId }, mindMapId }],
    getStandaloneMindMapToken(mindMapId),
  );
}

/**
 * Started by the learner's POST through its owed follow-up. The request's own run reads and
 * matches it; drawing runs once per map, so concurrent requests for one topic join one drawing.
 */
export async function mindMapRequestWorkflow({ learnerMapId }: MindMapRequestInput): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const request = await loadMindMapRequestStep({ learnerMapId, runId: workflowRunId });

  if (!request || request.status === "settled") {
    return;
  }

  const analytics = { distinctId: request.userId, runId: workflowRunId };

  try {
    if (request.sourceIds.length > 0) {
      await waitForMaterialReading({ kind: "sources", sourceIds: request.sourceIds });
    }

    if (request.status === "linked" && request.mindMapId) {
      await drawMap({ distinctId: request.userId, mindMapId: request.mindMapId });
      return;
    }

    const admission = await admitWords({ analytics, request });

    if (admission?.status === "linked" && admission.draw) {
      await drawMap({ distinctId: request.userId, mindMapId: admission.mindMapId });
    }
  } catch (error) {
    await failMindMapRequestStep(learnerMapId);
    throw error;
  }
}
