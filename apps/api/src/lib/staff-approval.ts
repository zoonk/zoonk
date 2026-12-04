import { type StaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { NextResponse } from "next/server";
import { createErrorResponse, httpStatus } from "./api-errors";

/** What a client does next: sign `options`, add a passkey, or ask again. */
export function staffWriteHoldResponse(hold: StaffWriteHold) {
  if (hold.status === "approvalNeeded") {
    return NextResponse.json(
      { options: hold.options, status: "approvalNeeded" },
      { status: httpStatus.preconditionRequired },
    );
  }

  if (hold.status === "needsPasskey") {
    return createErrorResponse({
      code: "PASSKEY_REQUIRED",
      message: "Add a passkey in Main's settings, then try again",
      status: httpStatus.forbidden,
    });
  }

  return createErrorResponse({
    code: "PASSKEY_APPROVAL_REFUSED",
    message: "Your passkey didn't approve this exact change, so nothing changed. Try again",
    status: httpStatus.forbidden,
  });
}
