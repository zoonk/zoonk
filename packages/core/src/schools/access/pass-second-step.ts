import "server-only";
import { randomInt } from "node:crypto";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { sendSecondStepCode } from "@zoonk/auth/school-emails";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getBaseUrl } from "@zoonk/utils/origin";
import { passPasskeyGate } from "../../approvals/passkey-gate";
import { digestSecret } from "./seal";
import { recordSecondStep } from "./second-step";
import { getSchoolCaller } from "./who";

const CODE_MS = 600_000;
/** Asked again within it, the email already on its way is the one to read. */
const RESEND_MS = 30_000;
const CODE_DIGITS = 6;
const CODE_BASE = 10;
const MOST_WRONG = 5;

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
const codeOf = ({ sessionId }: SecondStepPerson) => `school-second-step-code:${sessionId}`;

/** The code's digest and how many wrong ones came, in one row that a try holds until it's counted. */
function toValue({ digest, wrong }: { digest: string; wrong: number }): string {
  return `${wrong}:${digest}`;
}

function readValue(value: string): { digest: string; wrong: number } {
  const [wrong = "", digest = ""] = value.split(":");
  return { digest, wrong: Number(wrong) };
}

function digestCode(person: SecondStepPerson, code: string): string {
  return digestSecret(`second-step:${person.sessionId}:${code}`);
}

/** One at a time for each session, whoever sends them. */
function inTurn<T>(
  person: SecondStepPerson,
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${codeOf(person)}, 0))::text`;
    return run(tx);
  });
}

async function sendCode(person: SecondStepPerson): Promise<void> {
  const code = String(randomInt(CODE_BASE ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
  const identifier = codeOf(person);
  const now = Date.now();

  const isNew = await inTurn(person, async (tx) => {
    const sent = await tx.verification.findFirst({
      where: { createdAt: { gt: new Date(now - RESEND_MS) }, identifier },
    });

    if (sent && readValue(sent.value).wrong < MOST_WRONG) {
      return false;
    }

    await tx.verification.deleteMany({ where: { identifier } });

    await tx.verification.create({
      data: {
        expiresAt: new Date(now + CODE_MS),
        identifier,
        value: toValue({ digest: digestCode(person, code), wrong: 0 }),
      },
    });

    return true;
  });

  if (isNew) {
    await sendSecondStepCode({ code, email: person.email });
  }
}

export type SecondStep =
  | { email: string; status: "code" }
  | { options: PasskeyApprovalOptions; status: "passkey" }
  | { status: "signedOut" };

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

  await sendCode(person);
  return { email: person.email, status: "code" };
}

/** `gone`: it ended, was used or was missed too often, so only a new one opens. */
type Tried = "gone" | "right" | "wrong";

function tryCode(person: SecondStepPerson, code: string): Promise<Tried> {
  const identifier = codeOf(person);

  return inTurn(person, async (tx) => {
    const sent = await tx.verification.findFirst({
      where: { expiresAt: { gt: new Date() }, identifier },
    });

    const { digest, wrong } = readValue(sent?.value ?? "");

    if (!sent || wrong >= MOST_WRONG) {
      return "gone";
    }

    if (digest === digestCode(person, code)) {
      await tx.verification.deleteMany({ where: { identifier } });
      return "right";
    }

    await tx.verification.update({
      data: { value: toValue({ digest, wrong: wrong + 1 }) },
      where: { id: sent.id },
    });

    return wrong + 1 >= MOST_WRONG ? "gone" : "wrong";
  });
}

async function tryPasskey(person: SecondStepPerson, approval: PasskeyAssertion): Promise<Tried> {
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
): Promise<{ status: "gone" | "passed" | "signedOut" | "wrong" }> {
  const person = await getPerson();

  if (!person) {
    return { status: "signedOut" };
  }

  const tried =
    "code" in proof ? await tryCode(person, proof.code) : await tryPasskey(person, proof.approval);

  if (tried !== "right") {
    return { status: tried };
  }

  await recordSecondStep({ sessionId: person.sessionId, userId: person.userId });
  return { status: "passed" };
}
