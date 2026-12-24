import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { companyDayWorkflow } from "@/workflows/teams/company-day-workflow";
import { listCompaniesAtDawn } from "@zoonk/core/teams/today/company-day";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. It runs
 * every hour, and starts the day of each company where it's before work now.
 */
async function startTeamDays(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const now = new Date();
  const companies = await listCompaniesAtDawn(now);

  await Promise.all(
    companies.map((organizationId) => start(companyDayWorkflow, [{ now, organizationId }])),
  );

  return NextResponse.json({ companies: companies.length }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/team-days", startTeamDays);
