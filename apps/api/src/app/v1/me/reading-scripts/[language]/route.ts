import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readingScriptPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { readingScriptInputSchema } from "@zoonk/core/language/reading-script/reading-script-contract";
import { setReadingScript } from "@zoonk/core/language/reading-script/set-reading-script";
import { type NextRequest, NextResponse } from "next/server";

async function putReadingScript(
  request: NextRequest,
  context: RouteContext<"/v1/me/reading-scripts/[language]">,
) {
  const [path, input] = await Promise.all([
    readPathParams(context, readingScriptPathParamsSchema),
    readBody(request, readingScriptInputSchema),
  ]);

  const result = await setReadingScript({ input, language: path.language });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notOffered") {
    return createErrorResponse({
      code: accessErrorCodes.readingScriptNotOffered,
      message: "This language can't be read in that script",
      status: httpStatus.unprocessableEntity,
    });
  }

  return NextResponse.json(result.readingScript);
}

export const PUT = withApiErrorBoundary("/v1/me/reading-scripts/[language]", putReadingScript);
