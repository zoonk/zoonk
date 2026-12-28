import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import { getPersonForReader } from "@zoonk/core/people/public/get-person-for-reader";
import { NextResponse } from "next/server";

async function getPerson(_request: Request, context: RouteContext<"/v1/people/[username]">) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  const found = await getPersonForReader(username);
  return found ? NextResponse.json(withApiImageUrls(found)) : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/people/[username]", getPerson);
