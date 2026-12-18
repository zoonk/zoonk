import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { getHowYouLearn } from "@zoonk/core/profile/sayings/get-how-you-learn";
import { NextResponse } from "next/server";

async function getView() {
  const view = await getHowYouLearn();
  return view ? NextResponse.json(view) : errors.unauthorized();
}

export const GET = withApiErrorBoundary("/v1/me/how-you-learn", getView);
