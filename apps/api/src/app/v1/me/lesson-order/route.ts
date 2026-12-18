import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { getLessonOrder } from "@zoonk/core/profile/lens/get-lesson-order";
import { getSession } from "@zoonk/core/users/get-session";
import { NextResponse } from "next/server";

async function getOrder() {
  const [session, order] = await Promise.all([getSession(), getLessonOrder()]);
  return session ? NextResponse.json(order) : errors.unauthorized();
}

export const GET = withApiErrorBoundary("/v1/me/lesson-order", getOrder);
