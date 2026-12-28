import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import {
  type BlockPersonResult,
  blockPerson,
  unblockPerson,
} from "@zoonk/core/people/safety/block";
import { NextResponse } from "next/server";

type Context = RouteContext<"/v1/people/[username]/block">;

function toResponse({ status }: BlockPersonResult, blocked: boolean) {
  return status === "ready" ? NextResponse.json({ blocked }) : accessError(status);
}

async function block(_request: Request, context: Context) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  return toResponse(await blockPerson(username), true);
}

async function unblock(_request: Request, context: Context) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  return toResponse(await unblockPerson(username), false);
}

export const PUT = withApiErrorBoundary("/v1/people/[username]/block", block);
export const DELETE = withApiErrorBoundary("/v1/people/[username]/block", unblock);
