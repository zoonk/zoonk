import { withApiErrorBoundary } from "@/lib/api-handler";
import { getStaffMe } from "@zoonk/core/staff/get-staff-me";
import { staffResponse } from "../_utils/response";

export const GET = withApiErrorBoundary("/staff/me", async () => staffResponse(await getStaffMe()));
