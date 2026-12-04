import "server-only";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
  passkeyAssertionSchema,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type StaffWriteHold } from "@zoonk/core/staff/staff-write-approval";
import { z } from "zod";
import { postAdminApi } from "./admin-api";
import { APPROVAL_FIELD, type StaffWriteOutcome } from "./staff-approval-contract";

const HOLD_ERRORS = {
  approvalRefused: "Your passkey didn't approve this, so nothing changed. Try again.",
  needsPasskey: "Add a passkey in Main's settings first, then try again.",
} as const;

const PRECONDITION_REQUIRED = 428;

const approvalRequiredSchema = z.object({
  options: z.custom<PasskeyApprovalOptions>(
    (value) => typeof value === "object" && value !== null && "challenge" in value,
  ),
  status: z.literal("approvalNeeded"),
});

const passkeyRefusalSchema = z.object({
  error: z.object({ code: z.enum(["PASSKEY_APPROVAL_REFUSED", "PASSKEY_REQUIRED"]) }),
});

/** What the staff person's passkey signed for this write, when the form came back with it. */
export function readApproval(formData: FormData): PasskeyAssertion | undefined {
  const raw = formData.get(APPROVAL_FIELD);

  const parsed = z
    .string()
    .transform((text, context) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        context.addIssue({ code: "custom", message: "Not JSON" });
        return z.NEVER;
      }
    })
    .pipe(passkeyAssertionSchema)
    .safeParse(raw);

  return parsed.success ? parsed.data : undefined;
}

/** True when core held the write for its passkey approval instead of running it. */
export function isStaffWriteHold(result: { status: string }): result is StaffWriteHold {
  return ["approvalNeeded", "approvalRefused", "needsPasskey"].includes(result.status);
}

/** What the page does with a held write: ask the passkey to sign, or say why nothing changed. */
export function holdOutcome(hold: StaffWriteHold): StaffWriteOutcome {
  return hold.status === "approvalNeeded"
    ? { approval: hold.options, error: null }
    : { approval: null, error: HOLD_ERRORS[hold.status] };
}

/**
 * Sends a high-impact write to the API with the passkey's signature when the form carries one.
 * `held` is set when the API held it for approval, and `response` when it answered otherwise.
 */
export async function postStaffWrite({
  body,
  formData,
  path,
  sessionToken,
}: {
  body: Record<string, unknown>;
  formData: FormData;
  path: `/v1/${string}`;
  sessionToken: string;
}) {
  const response = await postAdminApi({
    body: { ...body, approval: readApproval(formData) },
    path,
    sessionToken,
  });

  if (response.status === PRECONDITION_REQUIRED) {
    const required = approvalRequiredSchema.safeParse(response.data);

    if (required.success) {
      return { held: holdOutcome(required.data), response };
    }
  }

  const refusal = passkeyRefusalSchema.safeParse(response.data);

  if (refusal.success) {
    const status =
      refusal.data.error.code === "PASSKEY_REQUIRED" ? "needsPasskey" : "approvalRefused";

    return { held: holdOutcome({ status }), response };
  }

  return { held: null, response };
}
