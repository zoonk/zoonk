import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, type SchoolKey, type SchoolKeyKind, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type Offers } from "../invitations/offers";
import { digestKey } from "./derive-key";
import { MOST_WRONG_TRIES } from "./key-students";

export type KeyOwner = { classId?: string; enrollmentId?: string; personId?: string };

/** An invitation also says what it was made for. */
type NewOwner = KeyOwner & { offers?: Offers };

/** Two codes can come out the same. Whoever's did tries again with another id. */
const MOST_TRIES = 5;

type NewKeys = { db: SchoolsDb; endsAt?: Date; kind: SchoolKeyKind; owners: readonly NewOwner[] };

function sameOwner(a: KeyOwner) {
  return (b: { classId: string | null; enrollmentId: string | null; personId: string | null }) =>
    (a.classId ?? null) === b.classId &&
    (a.enrollmentId ?? null) === b.enrollmentId &&
    (a.personId ?? null) === b.personId;
}

function toOwner({ classId, enrollmentId, personId }: KeyOwner) {
  return {
    ...(classId && { classId }),
    ...(enrollmentId && { enrollmentId }),
    ...(personId && { personId }),
  };
}

const isLive = {
  stoppedAt: { isNull: true },
  usedAt: { isNull: true },
} satisfies Filter<"schoolKeys">;

/** Stopped by wrong tries, and not taken back since for being lost or old. */
const isTriedOut = {
  stoppedAt: { isNotNull: true },
  wrongTries: { gte: MOST_WRONG_TRIES },
} satisfies Filter<"schoolKeys">;

export async function listLiveKeys({
  db,
  kind,
  now,
  owners,
}: {
  db: SchoolsDb;
  kind: SchoolKeyKind;
  now: Date;
  owners: readonly KeyOwner[];
}): Promise<SchoolKey[]> {
  if (owners.length === 0) {
    return [];
  }

  return db.query.schoolKeys.findMany({
    orderBy: { createdAt: "desc" },
    where: {
      ...isLive,
      AND: [{ OR: [{ endsAt: { isNull: true } }, { endsAt: { gt: now } }] }],
      OR: owners.map((owner) => toOwner(owner)),
      kind,
    },
  });
}

async function addKeys({ db, endsAt, kind, owners }: NewKeys, triesLeft: number): Promise<void> {
  if (owners.length === 0) {
    return;
  }

  if (triesLeft === 0) {
    throw new Error(`No free code was found for ${owners.length} new keys.`);
  }

  const rows = owners.map((owner) => {
    const id = randomUUID();
    return { ...owner, digest: digestKey({ id, kind }), endsAt, id, kind };
  });

  await db.insert(tables.schoolKeys).values(rows).onConflictDoNothing();

  const made = await db.query.schoolKeys.findMany({
    where: { ...isLive, OR: owners.map((owner) => toOwner(owner)), kind },
  });

  const missing = owners.filter((owner) => !made.some((key) => sameOwner(owner)(key)));
  await addKeys({ db, endsAt, kind, owners: missing }, triesLeft - 1);
}

/**
 * Whoever wrong tries kept out is back in with the pictures or the card they know, since a wrong one never
 * showed anybody the right ones.
 */
export async function letBackIn({
  db,
  enrollment,
}: {
  db: SchoolsDb;
  enrollment: { classId: string } | { id: { in: string[] } };
}): Promise<void> {
  await db
    .update(tables.schoolKeys)
    .set({ stoppedAt: null, wrongTries: 0 })
    .where(matching.schoolKeys({ ...isTriedOut, enrollment }));
}

/** Each owner's live key, made for whoever has none. A child who was kept out gets their own back. */
export async function ensureKeys({
  db,
  endsAt,
  kind,
  now,
  owners,
}: NewKeys & { now: Date }): Promise<{ id: string; owner: KeyOwner }[]> {
  const enrollmentIds = owners.flatMap(({ enrollmentId }) => enrollmentId ?? []);

  if (enrollmentIds.length > 0) {
    await letBackIn({ db, enrollment: { id: { in: enrollmentIds } } });
  }

  const there = await listLiveKeys({ db, kind, now, owners });
  const missing = owners.filter((owner) => !there.some((key) => sameOwner(owner)(key)));

  // An invitation past its end is taken out, so the new one is the only one there.
  if (missing.length > 0) {
    await db
      .update(tables.schoolKeys)
      .set({ stoppedAt: now })
      .where(
        matching.schoolKeys({
          ...isLive,
          OR: missing.map((owner) => toOwner(owner)),
          endsAt: { lte: now },
          kind,
        }),
      );
  }

  await addKeys({ db, endsAt, kind, owners: missing }, MOST_TRIES);

  const live = missing.length === 0 ? there : await listLiveKeys({ db, kind, now, owners });

  return owners.flatMap((owner) => {
    const key = live.find((row) => sameOwner(owner)(row));
    return key ? [{ id: key.id, owner }] : [];
  });
}

/** Takes back an owner's keys of one kind for good, and whoever is signed in with them is out. */
export async function stopKeys({
  db,
  kind,
  now,
  owner,
}: {
  db: SchoolsDb;
  kind: SchoolKeyKind;
  now: Date;
  owner: KeyOwner;
}): Promise<void> {
  await db
    .delete(tables.schoolSessions)
    .where(matching.schoolSessions({ key: { ...toOwner(owner), kind } }));

  await db
    .update(tables.schoolKeys)
    .set({ stoppedAt: now, wrongTries: 0 })
    .where(
      matching.schoolKeys({
        ...toOwner(owner),
        OR: [{ stoppedAt: { isNull: true } }, isTriedOut],
        kind,
      }),
    );
}
