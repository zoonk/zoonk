import "server-only";
import { type TeamsPerson } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type PeopleDb } from "../access/company-db";
import { type SystemDb } from "../access/system-db";
import { type TeamsNeed } from "../access/teams-actor";
import { digestToken, newToken } from "../joining/tokens";
import { type TeamsBillFacts, readTeamsBillFacts } from "../money/read-bill-facts";
import {
  type DueSoonFacts,
  type GivenFacts,
  type LeadWeekFacts,
  type NudgeFacts,
  readDueSoon,
  readGiven,
  readLeadWeek,
  readNudge,
} from "./read-work-messages";

/**
 * What each kind of message says, read when it leaves. A new kind is a line here, how it's read below, and its
 * words in the API (`apps/api/src/lib/teams/message-words.ts`): none of the three compiles without the others.
 * Never anything the company doesn't see of somebody, unless it goes to that person alone.
 */
export type TeamsMessageFacts = {
  /** To an owner, about the company's bill. */
  bill: TeamsBillFacts;
  /** Somebody said yes to them. */
  approved: { by: string | null };
  /** To whoever runs it: people wait for a yes. */
  asked: { names: string[] };
  /** A week before a day and two days before it, with everything of theirs that has it. */
  dueSoon: DueSoonFacts;
  /** Somebody gave them something. */
  given: GivenFacts;
  /** Their way in, which signs one person in once. */
  invite: {
    buddy: string | null;
    /** What's waiting for them first. */
    first: string | null;
    from: string | null;
    lead: string | null;
    path: string;
  };
  /** To whoever leads a team, on a Monday when somebody there needs them. */
  leadWeek: LeadWeekFacts;
  /** Somebody asked them something, or said a course they keep is wrong. */
  note: { from: string | null; path: string; words: string };
  /** Somebody answered what they wrote. */
  noteAnswer: { from: string | null; words: string };
  /** What whoever leads them wrote about something still open. */
  nudge: NudgeFacts;
};

export type TeamsMessageKind = keyof TeamsMessageFacts;

export type MessageGiven<Db> = {
  db: Db;
  message: TeamsRow<"TeamsMessage">;
  now: Date;
  person: TeamsPerson;
};

/** It's about whoever gets it, and nobody else hears it. */
type AboutThemselves<Facts> = {
  read: (given: MessageGiven<SystemDb>) => Promise<Facts | null>;
  to: "themselves";
};

/**
 * It's about the company or somebody else in it, so it leaves only while they still hold that role. `db` is cut to
 * whoever they reach on the day it leaves, as their pages are.
 */
type AboutOthers<Facts> = {
  read: (given: MessageGiven<PeopleDb>) => Promise<Facts | null>;
  to: Extract<TeamsNeed, "leads" | "owns" | "runs">;
};

type Readers = {
  /** `read` answers null when there's nothing to say anymore, and the message goes. */
  [Kind in TeamsMessageKind]:
    | AboutOthers<TeamsMessageFacts[Kind]>
    | AboutThemselves<TeamsMessageFacts[Kind]>;
};

const INVITE_DAYS = 14;

async function readName(db: SystemDb, id: string | null): Promise<string | null> {
  const person = id ? await db.teamsPerson.findFirst({ where: { id, leftOn: null } }) : null;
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

  bill: {
    read: ({ message, now }) =>
      readTeamsBillFacts({ now, organizationId: message.organizationId, what: message.about }),
    to: "owns",
  },

  dueSoon: { read: readDueSoon, to: "themselves" },

  given: { read: readGiven, to: "themselves" },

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
        readName(db, message.about),
        readLead(db, person.id),
      ]);

      return { buddy, first, from, lead, path: `/i/${token}` };
    },
    to: "themselves",
  },

  leadWeek: { read: readLeadWeek, to: "leads" },

  note: {
    read: async ({ db, message, person }) => {
      const note = await db.teamsNote.findFirst({
        include: { from: { select: { name: true } } },
        where: { answeredAt: null, id: message.about, toId: person.id },
      });

      return (
        note && {
          from: note.showsName ? note.from.name : null,
          path: `/notes/${note.id}`,
          words: note.words,
        }
      );
    },
    to: "themselves",
  },

  noteAnswer: {
    read: async ({ db, message, person }) => {
      const note = await db.teamsNote.findFirst({
        include: { to: { select: { name: true } } },
        where: { answerSeenAt: null, fromId: person.id, id: message.about },
      });

      return note?.answer ? { from: note.to?.name ?? null, words: note.answer } : null;
    },
    to: "themselves",
  },

  nudge: { read: readNudge, to: "themselves" },
};
