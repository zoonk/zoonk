import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { personPathParamsSchema } from "@/lib/openapi/schemas/people";
import { readPathParams } from "@/lib/request-input";
import { findMovedPage } from "@zoonk/core/people/public/find-moved-page";
import { getPersonForReader } from "@zoonk/core/people/public/get-person-for-reader";
import { NextResponse } from "next/server";

/** Whoever used a name somebody left, such as from a printed code, gets the page they have now. */
async function findPerson(username: string) {
  const found = await getPersonForReader(username);

  if (found) {
    return found;
  }

  const moved = await findMovedPage(username);
  return moved ? getPersonForReader(moved) : null;
}

async function getPerson(_request: Request, context: RouteContext<"/v1/people/[username]">) {
  const { username } = await readPathParams(context, personPathParamsSchema);
  const found = await findPerson(username);
  return found ? NextResponse.json(withApiImageUrls(found)) : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/people/[username]", getPerson);
