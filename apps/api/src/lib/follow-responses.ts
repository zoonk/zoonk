import { followBrandInputSchema } from "@zoonk/core/brands/directory/contract";
import {
  type FollowResult,
  type FollowTarget,
  follow,
  getFollow,
  markNewsSeen,
  unfollow,
} from "@zoonk/core/brands/following/follow";
import { NextResponse } from "next/server";
import { accessError, createErrorResponse, httpStatus } from "./api-errors";
import { readBody } from "./request-input";

function toResponse({ status }: FollowResult, following: boolean) {
  if (status === "agreementNeeded") {
    return createErrorResponse({
      code: "AGREEMENT_NEEDED",
      message: "Following this company shares a name and an email, which needs agreed: true",
      status: httpStatus.conflict,
    });
  }

  return status === "ready" ? NextResponse.json({ following }) : accessError(status);
}

export async function readFollowResponse(target: FollowTarget) {
  const result = await getFollow(target);

  return result.status === "ready"
    ? NextResponse.json({ following: result.following, needsAgreement: result.needsAgreement })
    : accessError(result.status);
}

export async function followResponse(request: Request, target: FollowTarget) {
  const { agreed } = await readBody(request, followBrandInputSchema);
  return toResponse(await follow({ agreed, target }), true);
}

export async function unfollowResponse(target: FollowTarget) {
  return toResponse(await unfollow(target), false);
}

export async function newsSeenResponse(target: FollowTarget) {
  const { status } = await markNewsSeen(target);

  if (status === "ready") {
    return new Response(null, { status: 204 });
  }

  return accessError(status === "unauthorized" ? status : "notFound");
}
