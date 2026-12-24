import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppAnswer } from "@/lib/schools/app-answers";
import { readSent } from "@/lib/schools/read-sent";
import { toSchoolResponse } from "@/lib/schools/school-responses";
import {
  findPhoneOperation,
  needsKey,
  runPhoneOperation,
} from "@zoonk/core/schools/phone/run-phone-operation";
import { isUuid } from "@zoonk/utils/uuid";

/**
 * Everything the schools' phone apps read and change, by name. Always a POST: a school's ids and a child's
 * name stay out of addresses, and nothing fetches a private record ahead of the person who opens it.
 */
async function runOperation(
  request: Request,
  { params }: RouteContext<"/v1/schools/[operation]">,
): Promise<Response> {
  const { operation: name } = await params;
  const operation = findPhoneOperation(name);

  if (!operation) {
    return errors.notFound();
  }

  const key = request.headers.get("idempotency-key") ?? undefined;

  if (key === undefined ? needsKey(operation) : !isUuid(key)) {
    return errors.badRequest("Idempotency-Key must be a UUID the device made for this change");
  }

  const sent = await readSent(request, operation.kind === "task" ? operation.files : null);

  if (!sent) {
    return errors.badRequest("This takes a form with `input` as JSON and its `file`");
  }

  const { files, input } = sent;
  const answer = await runPhoneOperation({ files, key, operation, sent: input });

  return toSchoolResponse({
    answer:
      answer.status === "ready"
        ? { data: await toAppAnswer({ data: answer.data, operation: name }), status: "ready" }
        : answer,
    operation,
    sent: input,
  });
}

export const POST = withApiErrorBoundary("/v1/schools/[operation]", runOperation);
