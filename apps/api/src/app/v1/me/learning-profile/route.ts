import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody, readQueryParams } from "@/lib/request-input";
import { countryLanguageQuerySchema } from "@zoonk/core/goals/country-catalog";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { learningProfileUpdateSchema } from "@zoonk/core/profile/learning-profile-contract";
import {
  type LearningProfileUpdateResult,
  updateLearningProfile,
} from "@zoonk/core/profile/update-learning-profile";
import { type NextRequest } from "next/server";
import { createLearningProfileResponse } from "./_utils/learning-profile-response";

async function getProfile(request: Request) {
  const { language } = readQueryParams(request, countryLanguageQuerySchema);
  const profile = await getLearningProfile(language);

  if (!profile) {
    return errors.unauthorized();
  }

  return createLearningProfileResponse(profile);
}

function getUpdateErrorResponse(
  result: Exclude<LearningProfileUpdateResult, { status: "updated" }>,
) {
  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "invalidCountry") {
    return createErrorResponse({
      code: "INVALID_COUNTRY",
      message: "Unknown country",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "goalNotFound") {
    return createErrorResponse({
      code: accessErrorCodes.goalNotFound,
      message: "Goal not found",
      status: httpStatus.notFound,
    });
  }

  return createErrorResponse({
    code: accessErrorCodes.glassesNotEarned,
    message: "These glasses haven't been earned yet",
    status: httpStatus.unprocessableEntity,
  });
}

async function updateProfile(request: NextRequest) {
  const { language } = readQueryParams(request, countryLanguageQuerySchema);
  const parsed = await readBody(request, learningProfileUpdateSchema);

  const result = await updateLearningProfile(parsed, language);

  if (result.status !== "updated") {
    return getUpdateErrorResponse(result);
  }

  return createLearningProfileResponse(result.profile);
}

export const GET = withApiErrorBoundary("/v1/me/learning-profile", getProfile);
export const PATCH = withApiErrorBoundary("/v1/me/learning-profile", updateProfile);
