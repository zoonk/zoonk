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
import { countOnceToday } from "../../brands/_utils/daily-count";
import { digestSecret } from "./seal";
import { recordSecondStep } from "./second-step";
import { getSchoolCaller } from "./who";

const CODE_MS = 600_000;
/** Asked again within it, the email already on its way is the one to read. */
const RESEND_MS = 30_000;
const CODE_DIGITS = 6;
const CODE_BASE = 10;
const MOST_WRONG = 5;
/** For one account in a day, however many codes it asks for and wherever it's signed in. */
const DAILY = { sends: 10, wrong: 15 } as const;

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

const dailyKeyOf = ({ userId }: SecondStepPerson, what: keyof typeof DAILY) =>
  `school-second-step-${what}:${userId}`;

/** False, and nothing counted, once this account has had its share of the day. */
function countToday(tx: TransactionClient, person: SecondStepPerson, what: keyof typeof DAILY) {
  return countOnceToday(tx, { key: dailyKeyOf(person, what), limit: DAILY[what] });
}

/** One at a time for each account, whoever sends them. */
function inTurn<T>(
  person: SecondStepPerson,
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-second-step:${person.userId}`}, 0))::text`;
    return run(tx);
  });
}

/** False when this account has asked for too many today. */
async function sendCode(person: SecondStepPerson): Promise<boolean> {
  const code = String(randomInt(CODE_BASE ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
  const identifier = codeOf(person);
  const now = Date.now();

  const sending = await inTurn(person, async (tx) => {
    const sent = await tx.verification.findFirst({
      where: { createdAt: { gt: new Date(now - RESEND_MS) }, identifier },
    });

    if (sent && readValue(sent.value).wrong < MOST_WRONG) {
      return "onItsWay";
    }

    const wrongToday = await tx.verification.count({
      where: { expiresAt: { gt: new Date(now) }, identifier: dailyKeyOf(person, "wrong") },
    });

    if (wrongToday >= DAILY.wrong || !(await countToday(tx, person, "sends"))) {
      return "tooMany";
    }

    await tx.verification.deleteMany({ where: { identifier } });

    await tx.verification.create({
      data: {
        expiresAt: new Date(now + CODE_MS),
        identifier,
        value: toValue({ digest: digestCode(person, code), wrong: 0 }),
      },
    });

    return "new";
  });

  if (sending === "new") {
    await sendSecondStepCode({ code, email: person.email });
  }

  return sending !== "tooMany";
}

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

  const isSent = await sendCode(person);
  return isSent ? { email: person.email, status: "code" } : { status: "tooMany" };
}

/** `gone`: it ended, was used or was missed too often, so only a new one opens. */
type Tried = "gone" | "right" | "tooMany" | "wrong";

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

    // Spent, the code goes too, or it could be guessed for free from here on.
    if (!(await countToday(tx, person, "wrong"))) {
      await tx.verification.deleteMany({ where: { identifier } });
      return "tooMany";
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
): Promise<{ status: "gone" | "passed" | "signedOut" | "tooMany" | "wrong" }> {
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
