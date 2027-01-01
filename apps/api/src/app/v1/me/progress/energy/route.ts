import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializeEnergy } from "@/lib/progress-serializers";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { NextResponse } from "next/server";

async function getCurrentUserEnergyRoute() {
  const energy = await getEnergyData();

  if (!energy) {
    return errors.unauthorized();
  }

  return NextResponse.json({ energy: serializeEnergy(energy) });
}

export const GET = withApiErrorBoundary("/v1/me/progress/energy", getCurrentUserEnergyRoute);
