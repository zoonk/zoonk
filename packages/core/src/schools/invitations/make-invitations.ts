import "server-only";
import { type SchoolKey, eq, matching, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { deriveCode, makeKeyLink } from "../keys/derive-key";
import { ensureKeys, listLiveKeys, stopKeys } from "../keys/live-keys";
import { listCodeWays } from "./holder-code";
import { type Offers, readOffers } from "./offers";

const INVITATION_DAYS = 14;
/** Pressed again this soon, it's the same press: a lost answer, or two people at once. */
const SAME_PRESS_MS = 2 * MS_PER_MINUTE;

export const invitedSchema = z.object({
  code: z.string(),
  /** It was just emailed to the same address, so it isn't sent again. */
  isOnItsWay: z.boolean(),
  link: z.string(),
  name: z.string(),
  personId: z.string(),
  until: z.iso.datetime(),
  /** This very code went by email before, whenever that was. */
  wasEmailed: z.boolean(),
});

export type Invited = z.infer<typeof invitedSchema>;

type Invitee = {
  /** Where it goes by email next. */
  email?: string | null;
  id: string;
  name: string;
  /** The jobs they have here. */
  roles: readonly string[];
};

/** Made to go by email, and it didn't: whoever it's for has nothing yet, so they're still to invite. */
export function isUnsent({ emailedAt, offers }: Pick<SchoolKey, "emailedAt" | "offers">): boolean {
  return readOffers(offers).emailedTo !== null && emailedAt === null;
}

/** Live codes that still open. One made for a phone or address that stopped since is over. */
export async function listOpenInvitations({
  db,
  now,
  personIds,
}: {
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
}) {
  const owners = personIds.map((personId) => ({ personId }));
  const keys = await listLiveKeys({ db, kind: "invitation", now, owners });
  const ways = await listCodeWays(db, personIds);

  return keys.filter(({ offers, personId }) => {
    const { holderId } = readOffers(offers);
    return !holderId || ways.get(personId ?? "")?.some(({ id }) => id === holderId);
  });
}

/**
 * Whoever got another job since their code was made needs a new one: the old one doesn't open it. So does whoever has
 * one that's over, or that went to another address: that may have been a slip, and a stranger has its link.
 */
async function stopOutdated({
  db,
  isNew,
  now,
  people,
}: {
  db: SchoolsDb;
  isNew: boolean;
  now: Date;
  people: readonly Invitee[];
}): Promise<void> {
  const personIds = people.map(({ id }) => id);
  const keys = await listOpenInvitations({ db, now, personIds });

  const outdated = people.filter(({ email, id, roles }) => {
    const own = keys
      .filter(({ personId }) => personId === id)
      .map(({ offers }) => readOffers(offers));

    const offered = new Set(own.flatMap((offers) => offers.roles));

    return (
      isNew ||
      own.length === 0 ||
      (email && own.some(({ emailedTo }) => emailedTo && emailedTo !== email)) ||
      roles.some((role) => !offered.has(role))
    );
  });

  for (const { id } of outdated) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db, kind: "invitation", now, owner: { personId: id } });
  }
}

/** One that was printed first and goes by email now is the same one, and knows where it went from then on. */
async function addressKeys({
  db,
  keys,
  people,
}: {
  db: SchoolsDb;
  keys: readonly SchoolKey[];
  people: readonly Invitee[];
}): Promise<void> {
  for (const { id, offers, personId } of keys) {
    const email = people.find((person) => person.id === personId)?.email;
    const own = readOffers(offers);

    if (email && own.emailedTo !== email) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.schoolKeys)
        .set({ offers: { ...own, emailedTo: email } satisfies Offers })
        .where(eq(tables.schoolKeys.id, id));
    }
  }
}

/** Claims each email before it goes, so one press sent twice, or by two people at once, is one email. */
async function claimSending({
  db,
  keys,
  now,
  people,
}: {
  db: SchoolsDb;
  keys: readonly SchoolKey[];
  now: Date;
  people: readonly Invitee[];
}): Promise<Set<string>> {
  const asked = new Set(people.flatMap(({ email, id }) => (email ? [id] : [])));
  const ids = keys.flatMap(({ id, personId }) => (personId && asked.has(personId) ? [id] : []));

  if (ids.length === 0) {
    return new Set();
  }

  const claimed = await db
    .update(tables.schoolKeys)
    .set({ emailedAt: now })
    .where(
      matching.schoolKeys({
        OR: [
          { emailedAt: { isNull: true } },
          { emailedAt: { lt: new Date(now.getTime() - SAME_PRESS_MS) } },
        ],
        id: { in: ids },
      }),
    )
    .returning({ id: tables.schoolKeys.id });

  return new Set(claimed.map(({ id }) => id));
}

/** The same code while it lasts, so a page printed twice is one page. */
export async function makeInvitations({
  db,
  isNew,
  now,
  people,
}: {
  db: SchoolsDb;
  isNew: boolean;
  now: Date;
  people: readonly Invitee[];
}): Promise<Invited[]> {
  await stopOutdated({ db, isNew, now, people });
  const endsAt = new Date(now.getTime() + INVITATION_DAYS * MS_PER_DAY);

  const personIds = people.map(({ id }) => id);
  const ways = await listCodeWays(db, personIds);

  const parents = await db.query.guardians.findMany({
    columns: { adultId: true },
    where: { adultId: { in: personIds }, maySee: true },
  });

  const opensChild = new Set(parents.map(({ adultId }) => adultId));

  const owners = people.map(({ email = null, id, roles }) => ({
    offers: {
      emailedTo: email,
      holderId: opensChild.has(id) ? (ways.get(id)?.[0]?.id ?? null) : null,
      roles: [...new Set(roles)],
    } satisfies Offers,
    personId: id,
  }));

  await ensureKeys({ db, endsAt, kind: "invitation", now, owners });
  const keys = await listLiveKeys({ db, kind: "invitation", now, owners });
  await addressKeys({ db, keys, people });
  const sending = await claimSending({ db, keys, now, people });

  return people.flatMap(({ email, id, name }) => {
    const key = keys.find(({ personId }) => personId === id);

    return key?.endsAt
      ? [
          {
            code: deriveCode(key),
            isOnItsWay: Boolean(email) && !sending.has(key.id),
            link: makeKeyLink(key),
            name,
            personId: id,
            until: key.endsAt.toISOString(),
            wasEmailed: key.emailedAt !== null,
          },
        ]
      : [];
  });
}
