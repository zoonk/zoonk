import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import {
  type FollowPersonResult,
  followPerson,
  getPersonTie,
  unfollowPerson,
} from "@zoonk/core/people/following/follow-person";
import { NextResponse } from "next/server";

type Context = RouteContext<"/v1/people/[username]/follow">;

function toResponse({ status }: FollowPersonResult, following: boolean) {
  return status === "ready" ? NextResponse.json({ following }) : accessError(status);
}

async function getFollow(_request: Request, context: Context) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  const tie = await getPersonTie(username);

  return tie.status === "ready"
    ? NextResponse.json({ following: tie.following, isOwn: tie.isOwn })
    : accessError(tie.status);
}

async function follow(_request: Request, context: Context) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  return toResponse(await followPerson(username), true);
}

async function unfollow(_request: Request, context: Context) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  return toResponse(await unfollowPerson(username), false);
}

export const GET = withApiErrorBoundary("/v1/people/[username]/follow", getFollow);
export const PUT = withApiErrorBoundary("/v1/people/[username]/follow", follow);
export const DELETE = withApiErrorBoundary("/v1/people/[username]/follow", unfollow);
