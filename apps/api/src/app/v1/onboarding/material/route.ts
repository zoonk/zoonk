import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startMaterialInputSchema } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import {
  getStartMaterial,
  saveStartMaterial,
} from "@zoonk/core/view-models/onboarding/start-material";
import { type NextRequest, NextResponse } from "next/server";

async function readMaterial() {
  const material = await getStartMaterial();
  return material ? NextResponse.json(material) : errors.unauthorized();
}

async function saveMaterial(request: NextRequest) {
  const input = await readBody(request, startMaterialInputSchema);
  const result = await saveStartMaterial(input);

  if (result.status === "saved") {
    return NextResponse.json(result.material);
  }

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "conflict") {
    return errors.conflict("The material has changed since this revision");
  }

  return createErrorResponse({
    code: "MATERIAL_UNAVAILABLE",
    message: "Material in sourceIds names none of the learner's uploads",
    status: httpStatus.unprocessableEntity,
  });
}

export const GET = withApiErrorBoundary("/v1/onboarding/material", readMaterial);
export const PUT = withApiErrorBoundary("/v1/onboarding/material", saveMaterial);
