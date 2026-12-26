import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getCoveringCompany } from "@zoonk/core/plus/get-covering-company";
import { NextResponse } from "next/server";

async function getCurrentUserAllowance() {
  const [allowance, coveredBy] = await Promise.all([getAllowance(), getCoveringCompany()]);

  if (!allowance) {
    return errors.unauthorized();
  }

  return NextResponse.json({
    ...allowance,
    coveredBy,
    resets: { day: allowance.resets.day.toISOString() },
  });
}

export const GET = withApiErrorBoundary("/v1/me/allowance", getCurrentUserAllowance);
