import { withApiErrorBoundary } from "@/lib/api-handler";
import { listStaffRecords } from "@zoonk/core/staff/records";
import { staffResponse } from "../../_utils/response";

export const POST = withApiErrorBoundary("/staff/records/list", async (request: Request) =>
  staffResponse(await listStaffRecords(() => request.json())),
);
