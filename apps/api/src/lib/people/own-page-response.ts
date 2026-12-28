import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiImageUrls } from "@/lib/file-urls";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { type SavePictureResult } from "@zoonk/core/people/pictures/save-picture";
import { type OwnPageRefusal } from "@zoonk/core/people/profile/get-own-page";
import { type OwnPageWriteResult } from "@zoonk/core/people/profile/write-result";
import { type WorkEmailProofResult } from "@zoonk/core/people/proof/work-email";
import { type PublishPageResult } from "@zoonk/core/people/publish/publish-page";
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
  if (isRefusedUsage(result)) {
    return usageDecisionError(result);
  }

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

  return ownPageRefusal(result);
}

const PUBLISH_NEEDS = {
  birthMonth: {
    code: ownPageErrorCodes.birthMonthNeeded,
    message: "Send `birthMonth` too: they turn 18 this year",
  },
  birthYear: { code: ownPageErrorCodes.birthYearNeeded, message: "Send `birthYear`" },
  username: {
    code: ownPageErrorCodes.usernameNeeded,
    message: "The page has no address until its owner chooses a username",
  },
} as const;

const DAY_LENGTH = 10;

export function publishPageResponse(result: PublishPageResult) {
  if (result.status === "incomplete") {
    return createErrorResponse({
      ...PUBLISH_NEEDS[result.needs],
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "tooYoung") {
    return createErrorResponse({
      code: ownPageErrorCodes.tooYoung,
      details: { adultOn: result.adultOn.toISOString().slice(0, DAY_LENGTH) },
      message: "Public pages are for people 18 and over",
      status: httpStatus.forbidden,
    });
  }

  if (result.status === "removed") {
    return createErrorResponse({
      code: ownPageErrorCodes.pageRemoved,
      message: "Zoonk took this page down",
      status: httpStatus.conflict,
    });
  }

  return ownPageWriteResponse(result);
}

export function savePictureResponse(result: SavePictureResult) {
  if (result.status === "pictureRefused") {
    return createErrorResponse({
      code: ownPageErrorCodes.pictureRefused,
      message: "This picture can't be on a public page",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "unreadable") {
    return createErrorResponse({
      code: ownPageErrorCodes.pictureUnreadable,
      message: "Send a JPEG, PNG or WebP picture",
      status: httpStatus.unprocessableEntity,
    });
  }

  return ownPageWriteResponse(result);
}

export function workEmailProofResponse(result: WorkEmailProofResult) {
  if (result.status === "expired") {
    return createErrorResponse({
      code: ownPageErrorCodes.codeExpired,
      message: "This code no longer works. Ask for another",
      status: httpStatus.gone,
    });
  }

  if (result.status === "wrong") {
    return createErrorResponse({
      code: ownPageErrorCodes.codeWrong,
      message: "This isn't the code that was sent",
      status: httpStatus.unprocessableEntity,
    });
  }

  return ownPageWriteResponse(result);
}
