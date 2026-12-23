import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { companyBillsWorkflow } from "@/workflows/brands/company-bills-workflow";
import { NextResponse } from "next/server";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public
 * URL.
 */
async function startCompanyBills(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const runId = await startOnce(companyBillsWorkflow, [], "company-bills");
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/company-bills", startCompanyBills);
