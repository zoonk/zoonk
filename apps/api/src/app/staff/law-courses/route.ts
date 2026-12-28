import { withApiErrorBoundary } from "@/lib/api-handler";
import { keepLawCourses } from "@zoonk/core/staff/keep-law-courses";
import { NextResponse } from "next/server";
import { loginRefusal } from "../_utils/login-refusal";

export const POST = withApiErrorBoundary("/staff/law-courses", async () => {
  const result = await keepLawCourses();

  if (result.status !== "ready") {
    return loginRefusal(result.status);
  }

  const { status: _status, ...kept } = result;
  return NextResponse.json(kept);
});
