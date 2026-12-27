import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { messageLanguageSchema } from "@zoonk/core/users/message-language-contract";
import { setMessageLanguage } from "@zoonk/core/users/set-message-language";
import { type NextRequest, NextResponse } from "next/server";

async function saveMessageLanguage(request: NextRequest) {
  const result = await setMessageLanguage(await readBody(request, messageLanguageSchema));

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  return new NextResponse(null, { status: 204 });
}

export const PUT = withApiErrorBoundary("/v1/me/message-language", saveMessageLanguage);
