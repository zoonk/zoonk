import "server-only";
import { randomInt } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { digestSecret } from "./seal";

const CODE_MS = 600_000;
/** Asked again within it, the one already on its way is the one to read. */
const RESEND_MS = 30_000;
const CODE_DIGITS = 6;
const CODE_BASE = 10;
const MOST_WRONG = 5;
/** For one owner in a day, however many codes are asked for and from wherever. */
const DAILY = { sends: 10, wrong: 15 } as const;

/** Six digits sent to someone, to prove it's them. */
export type CodeFor = {
  /** What it opens: this session, this phone. */
  opens: string;
  /** Whose share of the day it counts against. */
  owner: string;
  /** What it's for, so a code for one thing never does for another. */
  what: "family-code" | "new-contact" | "school-second-step";
};

const codeOf = ({ opens, what }: CodeFor) => `${what}-code:${opens}`;

const dailyKeyOf = ({ owner, what }: CodeFor, kind: keyof typeof DAILY) =>
  `${what}-${kind}:${owner}`;

/** The code's digest and how many wrong ones came, in one row that a try holds until it's counted. */
function toValue({ digest, wrong }: { digest: string; wrong: number }): string {
  return `${wrong}:${digest}`;
}

function readValue(value: string): { digest: string; wrong: number } {
  const [wrong = "", digest = ""] = value.split(":");
  return { digest, wrong: Number(wrong) };
}

function digestCode({ opens, what }: CodeFor, code: string): string {
  return digestSecret(`${what}:${opens}:${code}`);
}

/** False, and nothing counted, once this owner has had their share of the day. */
function countToday(tx: TransactionClient, asked: CodeFor, kind: keyof typeof DAILY) {
  return countOnceToday(tx, { key: dailyKeyOf(asked, kind), limit: DAILY[kind] });
}

/** One at a time for each owner, whoever asks. */
function inTurn<T>(
  { owner, what }: CodeFor,
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${what}:${owner}`}, 0))::text`;
    return run(tx);
  });
}

/** Makes a code and hands it to whatever sends it. False when too many were asked for today. */
export async function sendCode(
  asked: CodeFor,
  send: (code: string) => Promise<unknown>,
): Promise<boolean> {
  const code = String(randomInt(CODE_BASE ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
  const identifier = codeOf(asked);
  const now = Date.now();

  const sending = await inTurn(asked, async (tx) => {
    const sent = await tx.verification.findFirst({
      where: { createdAt: { gt: new Date(now - RESEND_MS) }, identifier },
    });

    if (sent && readValue(sent.value).wrong < MOST_WRONG) {
      return "onItsWay";
    }

    const wrongToday = await tx.verification.count({
      where: { expiresAt: { gt: new Date(now) }, identifier: dailyKeyOf(asked, "wrong") },
    });

    if (wrongToday >= DAILY.wrong || !(await countToday(tx, asked, "sends"))) {
      return "tooMany";
    }

    await tx.verification.deleteMany({ where: { identifier } });

    await tx.verification.create({
      data: {
        expiresAt: new Date(now + CODE_MS),
        identifier,
        value: toValue({ digest: digestCode(asked, code), wrong: 0 }),
      },
    });

    return "new";
  });

  if (sending === "new") {
    await send(code);
  }

  return sending !== "tooMany";
}

/** A code as somebody types it. */
export const sixDigitsSchema = z.string().regex(/^\d{6}$/u);

/** `gone`: it ended, was used or was missed too often, so only a new one opens. */
export type TriedCode = "gone" | "right" | "tooMany" | "wrong";

export function tryCode(asked: CodeFor, code: string): Promise<TriedCode> {
  const identifier = codeOf(asked);

  return inTurn(asked, async (tx) => {
    const sent = await tx.verification.findFirst({
      where: { expiresAt: { gt: new Date() }, identifier },
    });

    const { digest, wrong } = readValue(sent?.value ?? "");

    if (!sent || wrong >= MOST_WRONG) {
      return "gone";
    }

    if (digest === digestCode(asked, code)) {
      await tx.verification.deleteMany({ where: { identifier } });
      return "right";
    }

    // Spent, the code goes too, or it could be guessed for free from here on.
    if (!(await countToday(tx, asked, "wrong"))) {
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
