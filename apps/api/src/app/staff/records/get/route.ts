import { withApiErrorBoundary } from "@/lib/api-handler";
import { getStaffRecord } from "@zoonk/core/staff/records";
import { staffResponse } from "../../_utils/response";

export const POST = withApiErrorBoundary("/staff/records/get", async (request: Request) =>
  staffResponse(await getStaffRecord(() => request.json())),
);
