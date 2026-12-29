import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import { followUpsWorkflow, getFollowUpsToken } from "@/workflows/follow-ups/follow-ups-workflow";
import { chapterMindMapWorkflow } from "@/workflows/mind-maps/chapter-mind-map-workflow";
import {
  getChapterMindMapToken,
  getStandaloneMindMapToken,
} from "@/workflows/mind-maps/map-tokens";
import { standaloneMindMapWorkflow } from "@/workflows/mind-maps/standalone-mind-map-workflow";
import { startPageRemoval } from "@/workflows/people/page-removal-workflow";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const followUpsRequestSchema = z.union([
  z.object({ userId: uuidSchema() }),
  z.object({ chapterId: uuidSchema() }),
  z.object({ mindMapId: uuidSchema() }),
  z.object({ pageRemovalId: uuidSchema() }),
]);

function startRun(input: z.infer<typeof followUpsRequestSchema>) {
  if ("chapterId" in input) {
    return startOnce(
      chapterMindMapWorkflow,
      [{ chapterId: input.chapterId, redraw: true }],
      getChapterMindMapToken(input.chapterId),
    );
  }

  if ("mindMapId" in input) {
    return startOnce(
      standaloneMindMapWorkflow,
      [{ mindMapId: input.mindMapId, redraw: true }],
      getStandaloneMindMapToken(input.mindMapId),
    );
  }

  if ("pageRemovalId" in input) {
    return startPageRemoval(input.pageRemovalId);
  }

  return startOnce(followUpsWorkflow, [input], getFollowUpsToken(input.userId));
}

/** Core asks this after a write owed work; the run reads the work from the database. */
async function acceptFollowUps(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const input = await readBody(request, followUpsRequestSchema);

  const runId = await startRun(input);

  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/follow-ups", acceptFollowUps);
