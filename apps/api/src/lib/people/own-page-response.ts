import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiImageUrls } from "@/lib/file-urls";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { type OwnPageRefusal } from "@zoonk/core/people/profile/get-own-page";
import { type OwnPageWriteResult } from "@zoonk/core/people/profile/write-result";
import { NextResponse } from "next/server";
import { ownPageErrorCodes } from "./own-page-error-codes";

export function ownPageRefusal({ status }: OwnPageRefusal) {
  return status === "unauthorized"
    ? accessError(status)
    : createErrorResponse({
        code: ownPageErrorCodes.accountNeeded,
        message: "A guest has no page until they create an account",
        status: httpStatus.forbidden,
      });
}

/** Every write to one's own page answers the same way. */
export function ownPageWriteResponse(result: OwnPageWriteResult) {
  if (result.status === "saved") {
    return NextResponse.json(withApiImageUrls(result.change));
  }

  if (result.status === "refused") {
    return createErrorResponse({
      code: ownPageErrorCodes.wordsRefused,
      details: { ids: result.ids },
      message: "Some of these words can't be on a public page",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "full") {
    return createErrorResponse({
      code: ownPageErrorCodes.pageFull,
      message: "The page holds no more of these",
      status: httpStatus.conflict,
    });
  }

  if (result.status === "notFound") {
    return accessError(result.status);
  }

  return isRefusedUsage(result) ? usageDecisionError(result) : ownPageRefusal(result);
}
