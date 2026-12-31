import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { personSkillPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import { getSkillForReader } from "@zoonk/core/people/public/get-person-for-reader";
import { NextResponse } from "next/server";

async function getSkill(
  _request: Request,
  context: RouteContext<"/v1/people/[username]/skills/[skillId]">,
) {
  const found = await getSkillForReader(await readPathParams(context, personSkillPathParamsSchema));
  return found ? NextResponse.json(withApiImageUrls(found)) : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/people/[username]/skills/[skillId]", getSkill);
