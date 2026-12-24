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
import {
  type TeamsBillFacts,
  type TeamsCeilingFacts,
  readTeamsBillFacts,
  readTeamsCeilingFacts,
} from "../money/read-bill-facts";
import {
  type BuddyFacts,
  type FirstMonthFacts,
  type NewPeopleFacts,
  readBuddy,
  readFirstMonth,
  readNewPeople,
} from "../path/month-messages";
import {
  type ShownAnswerFacts,
  type ShownFacts,
  readShown,
  readShownAnswer,
} from "./read-practice-messages";
import {
  type DueSoonFacts,
  type GivenFacts,
  type LeadWeekFacts,
  type NudgeFacts,
  type StillRightFacts,
  readDueSoon,
  readGiven,
  readLeadWeek,
  readNudge,
  readStillRight,
} from "./read-work-messages";

/**
 * What each kind of message says, read when it leaves. A new kind is a line here, how it's read below, and its
 * words in the API (`apps/api/src/lib/teams/message-words.ts`): none of the three compiles without the others.
 * Never anything the company doesn't see of somebody, unless it goes to that person alone.
 */
export type TeamsMessageFacts = {
  /** To whoever asked about a course. `answer` is null when who they asked left without one. */
  answer: { answer: string | null; by: string | null; question: string; title: string };
  /** To an owner: somebody who runs it wants to bring the team in, and says how many and how much. */
  askedToPay: { from: string | null };
  /** To an owner, about the company's bill. */
  bill: TeamsBillFacts;
  /** To whoever runs it: AI is close to stopping, or stopped, until its first bill is paid. */
  ceiling: TeamsCeilingFacts;
  /** Somebody said yes to them. */
  approved: { by: string | null };
  /** To whoever runs it: people wait for a yes. */
  asked: { names: string[] };
  /** A week before a day and two days before it, with everything of theirs that has it. */
  dueSoon: DueSoonFacts;
  /** Each week, to whoever helps somebody new settle in. */
  buddy: BuddyFacts;
  /** Somebody gave them a first month, from a day. */
  firstMonth: FirstMonthFacts;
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
  /** On the day new people need something from them: a place made ready, somebody to meet, a yes. */
  newPeople: NewPeopleFacts;
  /** To one of the two who answer about a course. `from` is null when the name was left off. */
  question: { answerBy: Date | null; from: string | null; question: string; title: string };
  /** To whoever leads a team, on a Monday when somebody there needs them. */
  leadWeek: LeadWeekFacts;
  /** To whoever somebody picked to show a practice to. */
  shown: ShownFacts;
  /** To whoever showed it: what was said back. */
  shownAnswer: ShownAnswerFacts;
  /** The day came to ask whoever keeps a course if it's still right. */
  stillRight: StillRightFacts;
  /** Somebody said a course they keep is wrong. */
  wrong: { from: string | null; path: string; words: string };
  /** Whoever keeps the course answered that. */
  wrongAnswer: { from: string | null; words: string };
  /** What whoever leads them wrote about something still open. */
  nudge: NudgeFacts;
  /** They haven't read what the company sees of them, or it changed since. */
  notice: { hasReadBefore: boolean };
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

async function readName(
  db: Pick<PeopleDb, "teamsPerson">,
  id: string | null,
): Promise<string | null> {
  const person = id ? await db.teamsPerson.findFirst({ where: { id, leftOn: null } }) : null;
  return person?.name ?? null;
}

/** Whoever invited them by hand, or else whoever runs it. */
async function findInviter(
  db: SystemDb,
  { about, invitedId }: { about: string; invitedId: string },
): Promise<string | null> {
  const byHand = isUuid(about) ? await readName(db, about) : null;

  if (byHand) {
    return byHand;
  }

  const person = await db.teamsPerson.findFirst({
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    where: { id: { not: invitedId }, leftOn: null, role: { in: ["runs", "owns"] } },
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
      const isOver = note && (note.answer ? !note.answerSeenAt : note.toId === null);

      // Read on the page before this left, or still with who they asked: there's nothing to say.
      return isOver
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

  buddy: { read: readBuddy, to: "themselves" },

  ceiling: {
    read: ({ message, now }) =>
      readTeamsCeilingFacts({ now, organizationId: message.organizationId, what: message.about }),
    to: "runs",
  },

  dueSoon: { read: readDueSoon, to: "themselves" },

  firstMonth: { read: readFirstMonth, to: "themselves" },

  given: { read: readGiven, to: "themselves" },

  invite: {
    read: async ({ db, message, now, person }) => {
      if (person.userId) {
        return null;
      }

      const token = newToken();

      // Taken out, signed in or put right since it was read, nobody gets a way in.
      const { count } = await db.teamsPerson.updateMany({
        data: {
          inviteDigest: digestToken(token),
          inviteEndsAt: new Date(now.getTime() + INVITE_DAYS * MS_PER_DAY),
          inviteUsedAt: null,
        },
        where: {
          approvedAt: { not: null },
          // The key goes to the address it was read with, or to nobody: a new one is invited by itself.
          email: person.email,
          id: person.id,
          leftOn: null,
          userId: null,
        },
      });

      if (count === 0) {
        return null;
      }

      const [buddy, first, from, lead] = await Promise.all([
        readName(db, person.buddyId),
        readFirstWork(db, person.id),
        findInviter(db, { about: message.about, invitedId: person.id }),
        readLead(db, person.id),
      ]);

      return { buddy, first, from, lead, path: `/i/${token}` };
    },
    to: "themselves",
  },

  leadWeek: { read: readLeadWeek, to: "leads" },

  newPeople: { read: readNewPeople, to: "themselves" },

  notice: {
    read: async ({ message, person }) =>
      person.noticeHash === message.about ? null : { hasReadBefore: person.noticeHash !== null },
    to: "themselves",
  },

  nudge: { read: readNudge, to: "themselves" },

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

  shown: { read: readShown, to: "themselves" },

  shownAnswer: { read: readShownAnswer, to: "themselves" },

  stillRight: { read: readStillRight, to: "themselves" },

  wrong: {
    read: async ({ db, message, person }) => {
      const note = await db.teamsNote.findFirst({
        include: { from: { select: { name: true } } },
        where: { answeredAt: null, id: message.about, kind: "wrong", toId: person.id },
      });

      return (
        note && {
          from: note.showsName ? note.from.name : null,
          path: `/courses/notes/${note.id}`,
          words: note.words,
        }
      );
    },
    to: "themselves",
  },

  wrongAnswer: {
    read: async ({ db, message, person }) => {
      const note = await db.teamsNote.findFirst({
        include: { to: { select: { name: true } } },
        where: { answerSeenAt: null, fromId: person.id, id: message.about },
      });

      return note?.answer ? { from: note.to?.name ?? null, words: note.answer } : null;
    },
    to: "themselves",
  },
};
