import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { personProjectPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import { getProjectForReader } from "@zoonk/core/people/public/get-person-for-reader";
import { NextResponse } from "next/server";

async function getProject(
  _request: Request,
  context: RouteContext<"/v1/people/[username]/projects/[projectId]">,
) {
  const found = await getProjectForReader(
    await readPathParams(context, personProjectPathParamsSchema),
  );

  return found ? NextResponse.json(withApiImageUrls(found)) : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/people/[username]/projects/[projectId]", getProject);
