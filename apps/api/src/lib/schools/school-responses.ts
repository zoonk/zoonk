import {
  type PhoneOperation,
  type runPhoneOperation,
} from "@zoonk/core/schools/phone/run-phone-operation";
import { NextResponse } from "next/server";
import { type z } from "zod";
import { createErrorResponse, errors, httpStatus } from "../api-errors";

type Answer = Awaited<ReturnType<typeof runPhoneOperation>>;

/** @lintignore Knip's production run doesn't see the script that writes the schools' contract from this. */
export const schoolErrorCodes = {
  planEnded: "PLAN_ENDED",
  refused: "REFUSED",
  secondStepNeeded: "SECOND_STEP_NEEDED",
  tooManyTries: "TOO_MANY_TRIES",
} as const;

const NO_STORE = { "Cache-Control": "private, no-store" };

/** What the runner says once a school's plan is over and nothing changes there anymore. */
const PLAN_ENDED = "planEnded";

function refused({ name, now, reason }: Extract<Answer, { status: "refused" }>) {
  return reason === PLAN_ENDED
    ? createErrorResponse({
        code: schoolErrorCodes.planEnded,
        details: { reason },
        message: "The school's plan is over, so nothing changes there",
        status: httpStatus.paymentRequired,
      })
    : createErrorResponse({
        code: schoolErrorCodes.refused,
        details: { name, now, reason },
        message: "It can't be done as things are now",
        status: httpStatus.conflict,
      });
}

/** Each field that doesn't fit, as every other route of ours says it. */
function invalid(input: z.ZodObject, sent: unknown) {
  const { error } = input.safeParse(sent);
  return error ? errors.validation(error) : errors.badRequest();
}

/** One answer for each thing the runner can say, whatever was asked. */
export function toSchoolResponse({
  answer,
  operation: { input },
  sent,
}: {
  answer: Answer;
  operation: Pick<PhoneOperation, "input">;
  sent: unknown;
}): NextResponse {
  switch (answer.status) {
    case "ready":
      return NextResponse.json({ data: answer.data }, { headers: NO_STORE });
    case "held":
      return NextResponse.json({ held: true }, { status: httpStatus.accepted });
    case "invalid":
      return invalid(input, sent);
    case "notFound":
      return errors.notFound();
    case "refused":
      return refused(answer);
    case "secondStepNeeded":
      return createErrorResponse({
        code: schoolErrorCodes.secondStepNeeded,
        message: "Prove it's you with a code first",
        status: httpStatus.preconditionRequired,
      });
    case "signedOut":
      return errors.unauthorized();
    case "tooMany":
      return createErrorResponse({
        code: schoolErrorCodes.tooManyTries,
        message: "Too many tries for one day",
        status: httpStatus.tooManyRequests,
      });
    default:
      throw new Error("The schools' runner answered something new.");
  }
}
