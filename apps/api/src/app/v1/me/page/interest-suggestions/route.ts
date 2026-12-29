import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { getInterestSuggestions } from "@zoonk/core/people/profile/get-interest-suggestions";
import { NextResponse } from "next/server";

async function listSuggestions() {
  const result = await getInterestSuggestions();

  return result.status === "ready"
    ? NextResponse.json({ suggestions: result.suggestions })
    : ownPageRefusal(result);
}

export const GET = withApiErrorBoundary("/v1/me/page/interest-suggestions", listSuggestions);
