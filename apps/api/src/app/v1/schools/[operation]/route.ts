import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppAnswer } from "@/lib/schools/app-answers";
import { readSent } from "@/lib/schools/read-sent";
import { toSchoolResponse } from "@/lib/schools/school-responses";
import {
  opensByMessageLink,
  runByMessageLink,
} from "@zoonk/core/schools/messages/run-by-message-link";
import { type TaskAnswer } from "@zoonk/core/schools/phone/define-school-task";
import {
  findPhoneOperation,
  needsKey,
  runPhoneOperation,
} from "@zoonk/core/schools/phone/run-phone-operation";
import { MESSAGE_LINK_HEADER } from "@zoonk/core/schools/sessions/message-link-header";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

/** An old or stopped link says so, since its holder can still ask for a code. One nobody signed is just not there. */
async function answerLink({
  sent,
  ...asked
}: {
  key?: string;
  link: string;
  name: string;
  sent: unknown;
}): Promise<TaskAnswer<unknown>> {
  const input = z.record(z.string(), z.unknown()).safeParse(sent);
  const answer = await runByMessageLink({ ...asked, sent: input.data ?? {} });
  return answer.status === "linkEnded" ? { reason: answer.status, status: "refused" } : answer;
}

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

  const link = request.headers.get(MESSAGE_LINK_HEADER);

  // Whoever holds a message's link has that message and nothing more, whatever session they sent beside it.
  if (link !== null && !opensByMessageLink(name)) {
    return errors.notFound();
  }

  const sent = await readSent(request, operation.kind === "task" ? operation.files : null);

  if (!sent) {
    return errors.badRequest("This takes a form with `input` as JSON and its `file`");
  }

  const { files, input } = sent;

  const answer =
    link === null
      ? await runPhoneOperation({ files, key, operation, sent: input })
      : await answerLink({ key, link, name, sent: input });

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
