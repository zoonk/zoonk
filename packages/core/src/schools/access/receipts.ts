import "server-only";
import { createHash } from "node:crypto";
import { type SchoolReceipt, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "./in-schools";
import { ALREADY_SENT, type Outcome } from "./school-answer";
import { seal, unseal } from "./seal";
import { type FoundTarget } from "./targets";

type Sent = {
  capability: string;
  /** Made by the device before it first sent the change. */
  key: string;
  personId: string;
  sent: unknown;
  targetId: string;
};

type Earlier =
  | { output: unknown; status: "done" }
  | { status: "first" }
  | { status: "held" | "other" | "refused" };

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeys(item));
  }

  return value && typeof value === "object" && !(value instanceof Date)
    ? Object.fromEntries(
        Object.entries(value)
          .toSorted(([a], [b]) => a.localeCompare(b))
          .map(([key, item]) => [key, sortKeys(item)]),
      )
    : value;
}

function digest({ capability, personId, sent, targetId }: Sent): string {
  return createHash("sha256")
    .update(JSON.stringify([personId, capability, targetId, sortKeys(sent)]))
    .digest("hex");
}

/** What a change answered, which may be a student's own words. */
export function openReceipt({ output }: Pick<SchoolReceipt, "output">): unknown {
  return typeof output === "string" ? JSON.parse(unseal(output)) : undefined;
}

/** What the first one with this key was, for one sent again. The same key for anything else is `other`. */
async function readEarlier(db: SchoolsDb, sent: Sent): Promise<Earlier> {
  const { key, personId } = sent;
  const earlier = await db.query.schoolReceipts.findFirst({ where: { key, personId } });

  if (earlier?.digest !== digest(sent)) {
    return { status: "other" };
  }

  return earlier.outcome === "done"
    ? { output: openReceipt(earlier), status: "done" }
    : { status: earlier.outcome };
}

/**
 * Claims a change's key, inside its transaction and only once its person may make it. A second one with the
 * same key waits here for the first, then gets its answer. The same key for anything else gets none.
 */
export async function claimReceipt({ db, sent }: { db: SchoolsDb; sent: Sent }): Promise<Earlier> {
  const { capability, key, personId } = sent;

  const count =
    (
      await db
        .insert(tables.schoolReceipts)
        .values({ capability, digest: digest(sent), key, outcome: "done", personId })
        .onConflictDoNothing()
    ).rowCount ?? 0;

  return count === 1 ? { status: "first" } : readEarlier(db, sent);
}

/** Sealed as the phone reads it, so one sent again gets the same: a time as text, and nothing where a field is empty. */
export async function fillReceipt({
  db,
  key,
  output,
  personId,
}: {
  db: SchoolsDb;
  key: string;
  output: unknown;
  personId: string;
}): Promise<void> {
  await db
    .update(tables.schoolReceipts)
    .set({ output: seal(JSON.stringify(output)) })
    .where(matching.schoolReceipts({ key, personId }));
}

/** Keeps what someone sent after they'd left, for the office to accept or not. The same key for anything else is refused. */
export async function holdForOffice({
  db,
  sent,
  target,
}: {
  db: SchoolsDb;
  sent: Sent;
  target: FoundTarget;
}): Promise<Outcome> {
  const count =
    (
      await db
        .insert(tables.schoolReceipts)
        .values({
          asked: seal(JSON.stringify({ sent: sent.sent, targetId: target.id })),
          capability: sent.capability,
          digest: digest(sent),
          key: sent.key,
          outcome: "held",
          personId: sent.personId,
        })
        .onConflictDoNothing()
    ).rowCount ?? 0;

  const earlier = count === 1 ? null : await readEarlier(db, sent);

  // Someone who left isn't told what came of the first one.
  return earlier?.status === "other" ? ALREADY_SENT : { status: "held" };
}
