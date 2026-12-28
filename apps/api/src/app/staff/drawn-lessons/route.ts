import { withApiErrorBoundary } from "@/lib/api-handler";
import { listDrawnLessonsToFix } from "@zoonk/core/staff/drawn-lessons-to-fix";
import { type NextRequest } from "next/server";
import { staffResponse } from "../_utils/response";

export const GET = withApiErrorBoundary("/staff/drawn-lessons", async (request: NextRequest) =>
  staffResponse(await listDrawnLessonsToFix(Object.fromEntries(new URL(request.url).searchParams))),
);
