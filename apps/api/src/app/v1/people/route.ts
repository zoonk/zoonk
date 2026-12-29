import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { peopleSearchQuerySchema } from "@/lib/openapi/schemas/people";
import { readQueryParams } from "@/lib/request-input";
import { searchPeople } from "@zoonk/core/people/public/list-people";
import { withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { NextResponse } from "next/server";

async function findPeople(request: Request) {
  const people = await searchPeople(readQueryParams(request, peopleSearchQuerySchema));
  return NextResponse.json(withApiImageUrls({ people: await withoutHidden(people) }));
}

export const GET = withApiErrorBoundary("/v1/people", findPeople);
