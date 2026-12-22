import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readBody, readPathParams } from "@/lib/request-input";
import { followBrandInputSchema } from "@zoonk/core/brands/directory/contract";
import {
  type FollowBrandResult,
  followBrand,
  getBrandFollow,
  unfollowBrand,
} from "@zoonk/core/brands/following/follow-brand";
import { NextResponse } from "next/server";

type Context = RouteContext<"/v1/me/brands/[brandId]/follow">;

function toResponse({ status }: FollowBrandResult, following: boolean) {
  if (status === "agreementNeeded") {
    return createErrorResponse({
      code: "AGREEMENT_NEEDED",
      message: "Following this company shares a name and an email, which needs agreed: true",
      status: httpStatus.conflict,
    });
  }

  return status === "ready" ? NextResponse.json({ following }) : accessError(status);
}

async function getFollow(_request: Request, context: Context) {
  const { brandId } = await readPathParams(context, brandIdPathParamsSchema);
  const result = await getBrandFollow({ brandId });

  return result.status === "ready"
    ? NextResponse.json({ following: result.following, needsAgreement: result.needsAgreement })
    : accessError(result.status);
}

async function follow(request: Request, context: Context) {
  const [{ brandId }, { agreed }] = await Promise.all([
    readPathParams(context, brandIdPathParamsSchema),
    readBody(request, followBrandInputSchema),
  ]);

  return toResponse(await followBrand({ agreed, brandId }), true);
}

async function unfollow(_request: Request, context: Context) {
  const { brandId } = await readPathParams(context, brandIdPathParamsSchema);
  return toResponse(await unfollowBrand({ brandId }), false);
}

export const GET = withApiErrorBoundary("/v1/me/brands/[brandId]/follow", getFollow);
export const PUT = withApiErrorBoundary("/v1/me/brands/[brandId]/follow", follow);
export const DELETE = withApiErrorBoundary("/v1/me/brands/[brandId]/follow", unfollow);
