import { withApiErrorBoundary } from "@/lib/api-handler";
import { withdrawContentFixes } from "@zoonk/core/staff/content-fixes/withdraw-content-fix";
import { withdrawalResponse } from "../_utils/response";

export const POST = withApiErrorBoundary(
  "/staff/content-fixes/withdraw",
  async (request: Request) => withdrawalResponse(await withdrawContentFixes(() => request.json())),
);
