import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { exportCurrentUserMemory } from "@zoonk/core/memory/export-current-user-memory";
import { NextResponse } from "next/server";

async function exportMemory() {
  const exported = await exportCurrentUserMemory();

  if (!exported) {
    return errors.unauthorized();
  }

  return NextResponse.json(exported);
}

export const GET = withApiErrorBoundary("/v1/me/memory/export", exportMemory);
