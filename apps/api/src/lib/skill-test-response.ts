import { getSkillTest } from "@zoonk/core/skill-tests/sitting";
import { NextResponse } from "next/server";
import { accessError, errors } from "./api-errors";
import { withApiImageUrls } from "./file-urls";

export async function skillTestResponse(
  id: string,
  saved?: { status: "ready" | "notFound" | "unauthorized" | "invalidItem" },
) {
  if (saved?.status === "invalidItem") {
    return errors.unprocessableEntity();
  }

  if (saved && saved.status !== "ready") {
    return accessError(saved.status);
  }

  const result = await getSkillTest(id);

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls(result.sitting), {
        headers: { "Cache-Control": "no-store" },
      })
    : accessError(result.status);
}
