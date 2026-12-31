import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { getPractice } from "@zoonk/core/view-models/practice/get-practice";
import { practiceInputSchema } from "@zoonk/core/view-models/practice/practice-contract";
import { NextResponse } from "next/server";

async function readPractice(request: Request) {
  const result = await getPractice(readQueryParams(request, practiceInputSchema));

  return result.status === "ready"
    ? NextResponse.json(result.practice)
    : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/practice", readPractice);
