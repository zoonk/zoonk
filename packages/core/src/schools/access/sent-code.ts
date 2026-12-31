import "server-only";
import { randomInt } from "node:crypto";
import { type TransactionClient, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { digestSecret } from "./seal";

const CODE_MS = 600_000;
/** Asked again within it, the one already on its way is the one to read. */
const RESEND_MS = 30_000;
const CODE_DIGITS = 6;
const CODE_BASE = 10;
const MOST_WRONG = 5;
/** In a day. A link or a letter in other hands uses up its own share, and leaves its owner the rest. */
const MOST_SENT = { opens: 5, owner: 10 } as const;

/** Six digits sent to someone, to prove it's them. */
export type CodeFor = {
  /** What asked for it and what it opens: this session, this link, this letter. Never another's. */
  opens: string;
  /** Who gets it, however many ask. */
  owner: string;
  /** What it's for, so a code for one thing never does for another. */
  what:
    | "family-code"
    | "family-door"
    | "invited-account"
    | "new-contact"
    | "school-second-step"
    | "student-door"
    | "teacher-address";
};

/** One a link asked for opens it only while it's still that phone or address the link goes to. */
const codeOf = ({ opens, owner, what }: CodeFor) => `${what}-code:${opens}:${owner}`;

/** The code's digest and how many wrong ones came, in one row that a try holds until it's counted. */
function toValue({ digest, wrong }: { digest: string; wrong: number }): string {
  return `${wrong}:${digest}`;
}

function readValue(value: string): { digest: string; wrong: number } {
  const [wrong = "", digest = ""] = value.split(":");
  return { digest, wrong: Number(wrong) };
}

function digestCode(asked: CodeFor, code: string): string {
  return digestSecret(`${codeOf(asked)}:${code}`);
}

/** False once today's are used up. A way in that has had its own takes nothing from its owner's. */
async function countSent(tx: TransactionClient, asked: CodeFor): Promise<boolean> {
  const { opens, owner, what } = asked;

  return (
    (await countOnceToday(tx, { key: `${what}-sent-for:${opens}`, limit: MOST_SENT.opens })) &&
    (await countOnceToday(tx, { key: `${what}-sent-to:${owner}`, limit: MOST_SENT.owner }))
  );
}

/** One at a time for each owner, whoever asks. */
function inTurn<T>(
  { owner, what }: CodeFor,
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${what}:${owner}`}, 0))::text`,
    );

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
    const sent = await tx.query.verifications.findFirst({
      where: { createdAt: { gt: new Date(now - RESEND_MS) }, identifier },
    });

    if (sent && readValue(sent.value).wrong < MOST_WRONG) {
      return "onItsWay";
    }

    if (!(await countSent(tx, asked))) {
      return "tooMany";
    }

    await tx.delete(tables.verifications).where(eq(tables.verifications.identifier, identifier));

    await tx
      .insert(tables.verifications)
      .values({
        expiresAt: new Date(now + CODE_MS),
        identifier,
        value: toValue({ digest: digestCode(asked, code), wrong: 0 }),
      });

    return "new";
  });

  if (sending === "new") {
    await send(code);
  }

  return sending !== "tooMany";
}

/** A right one that opened nothing can be typed again, unless a new one is already on its way. */
export async function returnCode(asked: CodeFor, code: string): Promise<void> {
  const identifier = codeOf(asked);

  await inTurn(asked, async (tx) => {
    if (
      (await tx.$count(tables.verifications, eq(tables.verifications.identifier, identifier))) === 0
    ) {
      await tx
        .insert(tables.verifications)
        .values({
          expiresAt: new Date(Date.now() + CODE_MS),
          identifier,
          value: toValue({ digest: digestCode(asked, code), wrong: 0 }),
        });
    }
  });
}

/** A code as somebody types it. */
export const sixDigitsSchema = z.string().regex(/^\d{6}$/u);

/** `gone`: it ended, was used or was missed too often, so only a new one opens. */
export type TriedCode = "gone" | "right" | "wrong";

export function tryCode(asked: CodeFor, code: string): Promise<TriedCode> {
  const identifier = codeOf(asked);

  return inTurn(asked, async (tx) => {
    const sent = await tx.query.verifications.findFirst({
      where: { expiresAt: { gt: new Date() }, identifier },
    });

    const { digest, wrong } = readValue(sent?.value ?? "");

    if (!sent || wrong >= MOST_WRONG) {
      return "gone";
    }

    if (digest === digestCode(asked, code)) {
      await tx.delete(tables.verifications).where(eq(tables.verifications.identifier, identifier));
      return "right";
    }

    foundRow(
      await tx
        .update(tables.verifications)
        .set({ value: toValue({ digest, wrong: wrong + 1 }) })
        .where(eq(tables.verifications.id, sent.id))
        .returning({ id: tables.verifications.id }),
    );

    return wrong + 1 >= MOST_WRONG ? "gone" : "wrong";
  });
}
