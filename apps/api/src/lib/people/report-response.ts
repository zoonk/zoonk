import { accessError } from "@/lib/api-errors";
import { readBody } from "@/lib/request-input";
import { reportInputSchema } from "@zoonk/core/people/safety/contract";
import { type ReportTarget, reportPage } from "@zoonk/core/people/safety/report";
import { httpStatus } from "@zoonk/utils/http-status";

/** Every page is reported the same way. */
export async function answerReport({
  request,
  target,
}: {
  request: Request;
  target: ReportTarget;
}) {
  const input = await readBody(request, reportInputSchema);
  const { status } = await reportPage({ input, target });

  return status === "reported"
    ? new Response(null, { status: httpStatus.noContent })
    : accessError(status);
}
