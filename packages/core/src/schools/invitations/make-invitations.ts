import "server-only";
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

type Invitee = { id: string; name: string; roleIds: readonly string[] };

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
 * Whoever got another role since their code was made needs a new one: the old one doesn't open it. So does whoever
 * has one that's over.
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

  const outdated = people.filter(({ id, roleIds }) => {
    const own = keys.filter(({ personId }) => personId === id);
    const offered = new Set(own.flatMap((key) => readOffers(key.offers).roleIds));
    return isNew || own.length === 0 || roleIds.some((roleId) => !offered.has(roleId));
  });

  for (const { id } of outdated) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db, kind: "invitation", now, owner: { personId: id } });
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

  const owners = people.map(({ id, roleIds }) => ({
    offers: {
      holderId: opensChild.has(id) ? (ways.get(id)?.[0]?.id ?? null) : null,
      roleIds: [...roleIds],
    } satisfies Offers,
    personId: id,
  }));

  await ensureKeys({ db, endsAt, kind: "invitation", now, owners });
  const keys = await listLiveKeys({ db, kind: "invitation", now, owners });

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
