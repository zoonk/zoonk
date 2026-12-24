import "server-only";
import { type TeamsPerson } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { type PeopleDb } from "../access/company-db";
import { type SystemDb } from "../access/system-db";
import { type TeamsNeed } from "../access/teams-actor";
import { hasLivePlan } from "../has-live-plan";
import { digestToken, newToken } from "../joining/tokens";
import { type TeamsBillFacts, readTeamsBillFacts } from "../money/read-bill-facts";

/**
 * What each kind of message says, read when it leaves. A new kind is a line here, how it's read below, and its
 * words in the API (`apps/api/src/lib/teams/message-words.ts`): none of the three compiles without the others.
 * Never anything the company doesn't see of somebody, unless it goes to that person alone.
 */
export type TeamsMessageFacts = {
  /** To an owner: somebody who runs it wants to bring the team in, and says how many and how much. */
  askedToPay: { from: string | null };
  /** To an owner, about the company's bill. */
  bill: TeamsBillFacts;
  /** Somebody said yes to them. */
  approved: { by: string | null };
  /** To whoever runs it: people wait for a yes. */
  asked: { names: string[] };
  /** Their way in, which signs one person in once. */
  invite: {
    buddy: string | null;
    /** What's waiting for them first. */
    first: string | null;
    from: string | null;
    lead: string | null;
    path: string;
  };
  /** They haven't read what the company sees of them, or it changed since. */
  notice: { hasReadBefore: boolean };
};

export type TeamsMessageKind = keyof TeamsMessageFacts;

type Given<Db> = { db: Db; message: TeamsRow<"TeamsMessage">; now: Date; person: TeamsPerson };

/** It's about whoever gets it, and nobody else hears it. */
type AboutThemselves<Facts> = {
  read: (given: Given<SystemDb>) => Promise<Facts | null>;
  to: "themselves";
};

/**
 * It's about the company or somebody else in it, so it leaves only while they still hold that role. `db` is cut to
 * whoever they reach on the day it leaves, as their pages are.
 */
type AboutOthers<Facts> = {
  read: (given: Given<PeopleDb>) => Promise<Facts | null>;
  to: Extract<TeamsNeed, "leads" | "owns" | "runs">;
};

type Readers = {
  /** `read` answers null when there's nothing to say anymore, and the message goes. */
  [Kind in TeamsMessageKind]:
    | AboutOthers<TeamsMessageFacts[Kind]>
    | AboutThemselves<TeamsMessageFacts[Kind]>;
};

const INVITE_DAYS = 14;

async function readName(
  db: Pick<PeopleDb, "teamsPerson">,
  id: string | null,
): Promise<string | null> {
  const person = id ? await db.teamsPerson.findFirst({ where: { id, leftOn: null } }) : null;
  return person?.name ?? null;
}

/** Whoever invited them by hand, or else whoever runs it. */
async function findInviter(db: SystemDb, about: string): Promise<string | null> {
  const byHand = isUuid(about) ? await readName(db, about) : null;

  if (byHand) {
    return byHand;
  }

  const person = await db.teamsPerson.findFirst({
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    where: { leftOn: null, role: { in: ["runs", "owns"] } },
  });

  return person?.name ?? null;
}

async function readLead(db: SystemDb, personId: string): Promise<string | null> {
  const lead = await db.teamsGroupPerson.findFirst({
    include: { person: { select: { name: true } } },
    orderBy: [{ joinedOn: "asc" }, { personId: "asc" }],
    where: {
      group: { people: { some: { personId } } },
      leads: true,
      person: { leftOn: null },
      personId: { not: personId },
    },
  });

  return lead?.person.name ?? null;
}

async function readFirstWork(db: SystemDb, personId: string): Promise<string | null> {
  const work = await db.teamsWork.findFirst({
    include: { training: { select: { title: true } } },
    orderBy: [{ dueOn: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
    where: { doneOn: null, personId, training: { isNot: null } },
  });

  return work?.training?.title ?? null;
}

export const MESSAGE_READERS: Readers = {
  approved: {
    read: async ({ db, message }) => ({ by: await readName(db, message.about) }),
    to: "themselves",
  },

  asked: {
    read: async ({ db }) => {
      const waiting = await db.teamsPerson.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: { approvedAt: null, leftOn: null },
      });

      return waiting.length > 0 ? { names: waiting.map(({ name }) => name) } : null;
    },
    to: "leads",
  },

  askedToPay: {
    read: async ({ db, message, now }) =>
      (await hasLivePlan(message.organizationId, { now }))
        ? null
        : { from: await readName(db, message.about) },
    to: "owns",
  },

  bill: {
    read: ({ message, now }) =>
      readTeamsBillFacts({ now, organizationId: message.organizationId, what: message.about }),
    to: "owns",
  },

  invite: {
    read: async ({ db, message, now, person }) => {
      if (person.userId) {
        return null;
      }

      const token = newToken();

      // Taken out or signed in since it was read, nobody gets a way in.
      const { count } = await db.teamsPerson.updateMany({
        data: {
          inviteDigest: digestToken(token),
          inviteEndsAt: new Date(now.getTime() + INVITE_DAYS * MS_PER_DAY),
          inviteUsedAt: null,
        },
        where: { approvedAt: { not: null }, id: person.id, leftOn: null, userId: null },
      });

      if (count === 0) {
        return null;
      }

      const [buddy, first, from, lead] = await Promise.all([
        readName(db, person.buddyId),
        readFirstWork(db, person.id),
        findInviter(db, message.about),
        readLead(db, person.id),
      ]);

      return { buddy, first, from, lead, path: `/i/${token}` };
    },
    to: "themselves",
  },

  notice: {
    read: async ({ message, person }) =>
      person.noticeHash === message.about ? null : { hasReadBefore: person.noticeHash !== null },
    to: "themselves",
  },
};
