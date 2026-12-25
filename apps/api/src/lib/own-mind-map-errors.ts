import { type MindMapRequestResult } from "@zoonk/core/mind-maps/request-mind-map";
import { NextResponse } from "next/server";
import { errors, httpStatus, materialUnavailableError } from "./api-errors";
import { withApiImageUrls } from "./file-urls";
import { usageDecisionError } from "./lesson-player-errors";

/** A map still being read or drawn answers 202 with the run to follow, once it has one. */
export function mindMapRequestResponse(result: MindMapRequestResult) {
  switch (result.status) {
    case "unauthorized":
      return errors.unauthorized();
    case "conflict":
      return errors.conflict("This clientKey was already sent with other input");
    case "materialUnavailable":
      return materialUnavailableError(result.sourceIds);
    case "refused":
      return usageDecisionError(result.decision);
    case "ready": {
      const { mindMap, onboardingMissions } = result;
      const waiting = mindMap.status === "reading" || mindMap.status === "drawing";

      return NextResponse.json(withApiImageUrls({ mindMap, onboardingMissions }), {
        headers: mindMap.generationId
          ? { Location: `/v1/generations/${encodeURIComponent(mindMap.generationId)}` }
          : undefined,
        status: waiting ? httpStatus.accepted : httpStatus.ok,
      });
    }
    default:
      return result satisfies never;
  }
}
