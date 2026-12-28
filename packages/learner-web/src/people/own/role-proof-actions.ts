"use server";

import {
  type WorkEmailProofInput,
  workEmailInputSchema,
  workEmailProofInputSchema,
} from "@zoonk/core/people/proof/contract";
import { proveWorkEmail, requestWorkEmailCode } from "@zoonk/core/people/proof/work-email";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { logRefusedInput } from "../../lib/refused-input";

const askSchema = workEmailInputSchema.extend({ roleId: uuidSchema() });
const proofSchema = workEmailProofInputSchema.extend({ roleId: uuidSchema() });

export type AskedCode =
  | { id: string; status: "sent" }
  | { status: "address" | "failed" | "mailLimited" };

export async function askWorkCodeAction(
  input: Unchecked<{ email: string; roleId: string }>,
): Promise<AskedCode> {
  const parsed = askSchema.safeParse(input);

  // Whoever mistypes an address hears it's wrong, as they do for one at another company.
  if (!parsed.success) {
    return { status: "address" };
  }

  const result = await requestWorkEmailCode(parsed.data);

  if (result.status === "sent") {
    return { id: result.id, status: "sent" };
  }

  return result.status === "address" || result.status === "mailLimited"
    ? { status: result.status }
    : { status: "failed" };
}

export async function proveWorkAction(
  input: Unchecked<WorkEmailProofInput & { roleId: string }>,
): Promise<"expired" | "failed" | "proved" | "wrong"> {
  const parsed = proofSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("proveWorkAction", parsed.error);
    return "failed";
  }

  const { roleId, ...proof } = parsed.data;
  const { status } = await proveWorkEmail({ ...proof, roleId });

  if (status === "saved") {
    return "proved";
  }

  return status === "expired" || status === "wrong" ? status : "failed";
}
