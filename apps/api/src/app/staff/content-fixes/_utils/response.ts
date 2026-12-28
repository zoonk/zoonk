import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { type proposeContentFix } from "@zoonk/core/content-fixes/propose-content-fix";
import { type withdrawContentFixes } from "@zoonk/core/content-fixes/withdraw-content-fix";
import { NextResponse } from "next/server";
import { loginRefusal } from "../../_utils/login-refusal";

export function proposalResponse(result: Awaited<ReturnType<typeof proposeContentFix>>) {
  switch (result.status) {
    case "checked":
      return NextResponse.json({ fixes: result.fixes });
    case "proposed":
      return NextResponse.json(
        { batchId: result.batchId, fixes: result.fixes, reviewUrl: result.reviewUrl },
        { status: httpStatus.created },
      );
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "invalid":
      return errors.badRequest(result.message);
    case "notFound":
      return errors.notFound(result.message);
    case "error":
      return errors.internal();
    default:
      return result satisfies never;
  }
}

export function withdrawalResponse(result: Awaited<ReturnType<typeof withdrawContentFixes>>) {
  switch (result.status) {
    case "withdrawn":
      return NextResponse.json({
        batchId: result.batchId,
        fixes: result.fixes,
        withdrawn: result.withdrawn,
      });
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "invalid":
      return errors.badRequest(result.message);
    case "notFound":
      return errors.notFound(result.message);
    case "notProposer":
      return createErrorResponse({
        code: "NOT_PROPOSER",
        message: result.message,
        status: httpStatus.forbidden,
      });
    case "nothingToWithdraw":
      return errors.conflict(result.message);
    default:
      return result satisfies never;
  }
}
