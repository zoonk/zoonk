import "server-only";
import { type TeamsPerson } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type PeopleDb } from "../access/company-db";
import { type SystemDb } from "../access/system-db";
import { type TeamsNeed } from "../access/teams-actor";
import { digestToken, newToken } from "../joining/tokens";

/**
 * What each kind of message says, read when it leaves. A new kind is a line here, how it's read below, and its
 * words in the API (`apps/api/src/lib/teams/message-words.ts`): none of the three compiles without the others.
 * Never anything the company doesn't see of somebody, unless it goes to that person alone.
 */
export type TeamsMessageFacts = {
  /** To whoever asked about a course. */
  answer: { answer: string; by: string | null; question: string; title: string };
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
  /** To one of the two who answer about a course. `from` is null when the name was left off. */
  question: { answerBy: Date | null; from: string | null; question: string; title: string };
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

function readQuestion(db: SystemDb, id: string) {
  return db.teamsNote.findFirst({
    include: {
      from: { select: { name: true } },
      to: { select: { name: true } },
      training: { select: { title: true } },
    },
    where: { id, kind: "question" },
  });
}

export const MESSAGE_READERS: Readers = {
  answer: {
    read: async ({ db, message }) => {
      const note = await readQuestion(db, message.about);

      // Read on the page before this left, there's nothing to say.
      return note?.answer && !note.answerSeenAt
        ? {
            answer: note.answer,
            by: note.to?.name ?? null,
            question: note.words,
            title: note.training?.title ?? "",
          }
        : null;
    },
    to: "themselves",
  },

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

  question: {
    read: async ({ db, message }) => {
      const note = await readQuestion(db, message.about);

      return note && !note.answeredAt
        ? {
            answerBy: note.answerBy,
            from: note.showsName ? note.from.name : null,
            question: note.words,
            title: note.training?.title ?? "",
          }
        : null;
    },
    to: "themselves",
  },
};
