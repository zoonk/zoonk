import { getTownChoices } from "@zoonk/core/schools/town/get-town";
import { isUuid } from "@zoonk/utils/uuid";
import { type NextRequest } from "next/server";

/** What a town's office looks for while it picks its schools. Null for anyone else. */
export async function GET({ nextUrl: { searchParams } }: NextRequest) {
  const townId = searchParams.get("town");

  const answer = isUuid(townId)
    ? await getTownChoices(townId, {
        inTown: searchParams.get("inTown"),
        typed: searchParams.get("typed") ?? "",
      })
    : null;

  return Response.json(answer?.status === "ready" ? answer.data : null, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
