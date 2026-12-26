import { withApiErrorBoundary } from "@/lib/api-handler";
import { findSchoolCustomers } from "@zoonk/core/schools/staff/propose-school-plan";
import { staffResponse } from "../_utils/response";

export const GET = withApiErrorBoundary("/staff/schools", async (request: Request) =>
  staffResponse(await findSchoolCustomers(new URL(request.url).searchParams.get("search"))),
);
