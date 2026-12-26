import { withApiErrorBoundary } from "@/lib/api-handler";
import { proposeSchoolPlan } from "@zoonk/core/schools/staff/propose-school-plan";
import { staffResponse } from "../_utils/response";

export const POST = withApiErrorBoundary("/staff/school-plans", async (request: Request) =>
  staffResponse(await proposeSchoolPlan(() => request.json())),
);
