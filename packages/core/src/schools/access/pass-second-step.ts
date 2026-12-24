import "server-only";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { sendSecondStepCode } from "@zoonk/auth/school-emails";
import { prisma } from "@zoonk/db";
import { getBaseUrl } from "@zoonk/utils/origin";
import { passPasskeyGate } from "../../approvals/passkey-gate";
import { recordSecondStep } from "./second-step";
import { type CodeFor, type TriedCode, sendCode, tryCode } from "./sent-code";
import { getSchoolCaller } from "./who";

type SecondStepPerson = { email: string; sessionId: string; userId: string };

async function getPerson(): Promise<SecondStepPerson | null> {
  const caller = await getSchoolCaller();

  if (caller?.kind !== "adult") {
    return null;
  }

  const user = await prisma.user.findUnique({
    select: { email: true },
    where: { id: caller.userId },
  });

  return user && { email: user.email, sessionId: caller.sessionId, userId: caller.userId };
}

const passkeyOf = ({ sessionId }: SecondStepPerson) => `school-second-step-passkey:${sessionId}`;

const codeFor = ({ sessionId, userId }: SecondStepPerson): CodeFor => ({
  opens: sessionId,
  owner: userId,
  what: "school-second-step",
});

export type SecondStep =
  | { email: string; status: "code" }
  | { options: PasskeyApprovalOptions; status: "passkey" }
  | { status: "signedOut" | "tooMany" };

/** Asks for one of the person's passkeys, or emails a code when they have none or it isn't at hand. */
export async function askSecondStep({ byEmail }: { byEmail: boolean }): Promise<SecondStep> {
  const person = await getPerson();

  if (!person) {
    return { status: "signedOut" };
  }

  const gate = byEmail
    ? null
    : await passPasskeyGate({ identifier: passkeyOf(person), userId: person.userId });

  if (gate?.status === "approvalNeeded") {
    return { options: gate.options, status: "passkey" };
  }

  const { email } = person;
  const isSent = await sendCode(codeFor(person), (code) => sendSecondStepCode({ code, email }));
  return isSent ? { email: person.email, status: "code" } : { status: "tooMany" };
}

async function tryPasskey(
  person: SecondStepPerson,
  approval: PasskeyAssertion,
): Promise<TriedCode> {
  const { status } = await passPasskeyGate({
    approval,
    identifier: passkeyOf(person),
    origin: new URL(getBaseUrl()).origin,
    userId: person.userId,
  });

  return status === "approved" ? "right" : "wrong";
}

export type SecondStepProof = { approval: PasskeyAssertion } | { code: string };

/** Lets this very session past the second step for twelve hours, once its proof is right. */
export async function passSecondStep(
  proof: SecondStepProof,
): Promise<{ status: "gone" | "passed" | "signedOut" | "tooMany" | "wrong" }> {
  const person = await getPerson();

  if (!person) {
    return { status: "signedOut" };
  }

  const tried =
    "code" in proof
      ? await tryCode(codeFor(person), proof.code)
      : await tryPasskey(person, proof.approval);

  if (tried !== "right") {
    return { status: tried };
  }

  await recordSecondStep({ sessionId: person.sessionId, userId: person.userId });
  return { status: "passed" };
}
