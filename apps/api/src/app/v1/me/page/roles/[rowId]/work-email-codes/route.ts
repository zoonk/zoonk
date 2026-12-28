import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageErrorCodes } from "@/lib/people/own-page-error-codes";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { workEmailInputSchema } from "@zoonk/core/people/proof/contract";
import { requestWorkEmailCode } from "@zoonk/core/people/proof/work-email";
import { NextResponse } from "next/server";

async function sendCode(
  request: Request,
  context: RouteContext<"/v1/me/page/roles/[rowId]/work-email-codes">,
) {
  const [{ email }, { rowId }] = await Promise.all([
    readBody(request, workEmailInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  const result = await requestWorkEmailCode({ email, roleId: rowId });

  if (result.status === "sent") {
    return NextResponse.json(
      { expiresAt: result.expiresAt.toISOString(), id: result.id },
      { status: httpStatus.created },
    );
  }

  if (result.status === "address") {
    return createErrorResponse({
      code: ownPageErrorCodes.notWorkEmail,
      message: "Not a person's own address at the company's domain",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "mailLimited") {
    return createErrorResponse({
      code: ownPageErrorCodes.tooManyCodes,
      message: "Too many codes were sent today",
      status: httpStatus.tooManyRequests,
    });
  }

  return result.status === "notFound" ? accessError(result.status) : ownPageRefusal(result);
}

export const POST = withApiErrorBoundary("/v1/me/page/roles/[rowId]/work-email-codes", sendCode);
