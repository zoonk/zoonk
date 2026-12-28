import "server-only";
import { type SchoolKey, eq, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { deriveCode, makeKeyLink } from "../keys/derive-key";
import { ensureKeys, listLiveKeys, stopKeys } from "../keys/live-keys";
import { listCodeWays } from "./holder-code";
import { type Offers, readOffers } from "./offers";

const INVITATION_DAYS = 14;

export const invitedSchema = z.object({
  code: z.string(),
  link: z.string(),
  name: z.string(),
  personId: z.string(),
  until: z.iso.datetime(),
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

  return people.flatMap(({ id, name }) => {
    const key = keys.find(({ personId }) => personId === id);

    return key?.endsAt
      ? [
          {
            code: deriveCode(key),
            link: makeKeyLink(key),
            name,
            personId: id,
            until: key.endsAt.toISOString(),
          },
        ]
      : [];
  });
}
