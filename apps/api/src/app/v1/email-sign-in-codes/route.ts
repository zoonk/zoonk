import { getEmailSessionErrorResponse } from "@/app/v1/sessions/_utils/session-errors";
import { respondOrThrow } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { emailSignInCodeRequestSchema } from "@/lib/openapi/schemas/sessions";
import { readBody } from "@/lib/request-input";
import { createEmailSignInCode } from "@zoonk/auth/native-sessions";
import { safeAsync } from "@zoonk/utils/error";
import { type NextRequest } from "next/server";

async function createEmailSignInCodeRoute(request: NextRequest) {
  const parsed = await readBody(request, emailSignInCodeRequestSchema);

  const { error } = await safeAsync(() =>
    createEmailSignInCode({
      email: parsed.email,
      headers: request.headers,
      requestURL: request.url,
    }),
  );

  if (error) {
    return respondOrThrow(error, getEmailSessionErrorResponse(error));
  }

  return new Response(null, { status: 204 });
}

export const POST = withApiErrorBoundary("/v1/email-sign-in-codes", createEmailSignInCodeRoute);
