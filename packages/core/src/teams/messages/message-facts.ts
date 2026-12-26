import "server-only";
import { type TeamsMessage, type TeamsPerson, type TransactionClient, asc } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type PeopleDb } from "../access/company-db";
import { type Reads } from "../access/open-door";
import { type SystemDb } from "../access/system-db";
import { type TeamsNeed } from "../access/teams-actor";
import { hasLivePlan } from "../has-live-plan";
import { findInviter } from "../joining/_utils/find-inviter";
import { readWhatWaits } from "../joining/_utils/read-what-waits";
import { type LeftFacts, readLeft } from "../leaving/left-message";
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
import { readLastDayBefore } from "../people/_utils/read-hand-over";
import { readToday } from "../people/_utils/read-today";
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
  type ToTeachFacts,
  findCoursePath,
  readDueSoon,
  readGiven,
  readLeadWeek,
  readNudge,
  readStillRight,
  readToTeach,
} from "./read-work-messages";

/**
 * Read when the message leaves. A new kind is a line here, how it's read below, and its words in the API
 * (`apps/api/src/lib/teams/message-words.ts`): none of the three compiles without the others. Never anything
 * the company doesn't see of somebody, unless it goes to that person alone.
 */
export type TeamsMessageFacts = {
  /** `path`: the course, for whoever has to ask somebody else. An answer is on Today. */
  answer: {
    answer: string | null;
    by: string | null;
    path: string;
    question: string;
    title: string;
  };
  askedToPay: { from: string | null };
  bill: TeamsBillFacts;
  ceiling: TeamsCeilingFacts;
  approved: { by: string | null };
  asked: { names: string[] };
  dueSoon: DueSoonFacts;
  buddy: BuddyFacts;
  firstMonth: FirstMonthFacts;
  given: GivenFacts;
  invite: {
    buddy: string | null;
    from: string | null;
    lead: string | null;
    /** Their first day, while it's ahead. */
    startsOn: Date | null;
    /** What they were given, soonest first. */
    waits: string[];
  };
  newPeople: NewPeopleFacts;
  /** `wasLeavingOn`: a last day they had, which owning it took off. */
  nowOwns: { wasLeavingOn: Date | null };
  question: { answerBy: Date | null; from: string | null; question: string; title: string };
  leadWeek: LeadWeekFacts;
  left: LeftFacts;
  shown: ShownFacts;
  shownAnswer: ShownAnswerFacts;
  stillRight: StillRightFacts;
  toTeach: ToTeachFacts;
  wrong: { from: string | null; path: string; words: string };
  wrongAnswer: { from: string | null; words: string };
  nudge: NudgeFacts;
  notice: { hasReadBefore: boolean };
};

export type TeamsMessageKind = keyof TeamsMessageFacts;

export type MessageGiven<Db> = {
  db: Db;
  message: TeamsMessage;
  now: Date;
  person: TeamsPerson;
  /** The write that sends it, for core's functions that read what isn't in `db`, such as the bill. */
  tx: TransactionClient;
};

/** It's about whoever gets it, and nobody else hears it. */
type AboutThemselves<Facts> = {
  read: (given: MessageGiven<SystemDb>) => Promise<Facts | null>;
  to: "themselves";
};

/**
 * It leaves only while they still hold that role. `db` is cut to whoever they reach on the day it leaves, as
 * their pages are.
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

async function readName(db: Reads<"teamsPeople">, id: string | null): Promise<string | null> {
  const person = id
    ? await db.query.teamsPeople.findFirst({ where: { id, leftOn: { isNull: true } } })
    : null;

  return person?.name ?? null;
}

async function readLead(db: SystemDb, personId: string): Promise<string | null> {
  const lead = await db.query.teamsGroupPeople.findFirst({
    orderBy: (row) => [asc(row.joinedOn), asc(row.personId)],
    where: {
      group: { people: { personId } },
      leads: true,
      person: { leftOn: { isNull: true } },
      personId: { ne: personId },
    },
    with: { person: { columns: { name: true } } },
  });

  return lead?.person.name ?? null;
}

function readQuestion(db: SystemDb, id: string) {
  return db.query.teamsNotes
    .findFirst({
      where: { id, kind: "question" },
      with: {
        from: { columns: { name: true } },
        to: { columns: { name: true } },
        training: { columns: { title: true } },
      },
    })
    .then((row) => row ?? null);
}

export const MESSAGE_READERS: Readers = {
  answer: {
    read: async ({ db, message, now, person, tx }) => {
      const note = await readQuestion(db, message.about);
      const isOver = note && (note.answer ? !note.answerSeenAt : note.toId === null);

      // Read on the page before this left, or still with who they asked: there's nothing to say.
      if (!isOver) {
        return null;
      }

      const { answer, to, training, trainingId, words } = note;

      return {
        answer,
        by: to?.name ?? null,
        path: answer
          ? ""
          : await findCoursePath({ db, now, tx }, { personId: person.id, trainingId }),
        question: words,
        title: training?.title ?? "",
      };
    },
    to: "themselves",
  },

  approved: {
    // Whoever a plan or a day let in has nobody to name.
    read: async ({ db, message: { about } }) => ({
      by: isUuid(about) ? await readName(db, about) : null,
    }),
    to: "themselves",
  },

  asked: {
    read: async ({ db }) => {
      const waiting = await db.query.teamsPeople.findMany({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
      });

      return waiting.length > 0 ? { names: waiting.map(({ name }) => name) } : null;
    },
    to: "leads",
  },

  askedToPay: {
    read: async ({ db, message, now, tx }) =>
      (await hasLivePlan(message.organizationId, { db: tx, now }))
        ? null
        : { from: await readName(db, message.about) },
    to: "owns",
  },

  bill: {
    read: ({ message, now, tx }) =>
      readTeamsBillFacts(tx, { now, organizationId: message.organizationId, what: message.about }),
    to: "owns",
  },

  buddy: { read: readBuddy, to: "themselves" },

  ceiling: {
    read: ({ message, now, tx }) =>
      readTeamsCeilingFacts(tx, {
        now,
        organizationId: message.organizationId,
        what: message.about,
      }),
    to: "runs",
  },

  dueSoon: { read: readDueSoon, to: "themselves" },

  firstMonth: { read: readFirstMonth, to: "themselves" },

  given: { read: readGiven, to: "themselves" },

  invite: {
    read: async ({ db, message, now, person, tx }) => {
      if (person.userId) {
        return null;
      }

      const [buddy, from, lead, waits, { today }] = await Promise.all([
        readName(db, person.buddyId),
        findInviter(db, { about: message.about, invitedId: person.id }),
        readLead(db, person.id),
        readWhatWaits({ client: db, tx }, person),
        readToday(db, now),
      ]);

      const { firstDay } = person;

      return {
        buddy,
        from,
        lead,
        startsOn: firstDay && firstDay > today ? firstDay : null,
        waits: waits.map(({ title }) => title),
      };
    },
    to: "themselves",
  },

  leadWeek: { read: readLeadWeek, to: "leads" },

  left: { read: readLeft, to: "themselves" },

  newPeople: { read: readNewPeople, to: "themselves" },

  notice: {
    read: async ({ message, person }) =>
      person.noticeHash === message.about ? null : { hasReadBefore: person.noticeHash !== null },
    to: "themselves",
  },

  // Whoever gave it to somebody else since has nothing to hear.
  nowOwns: {
    read: async ({ person: { id: personId, organizationId }, tx }) => ({
      wasLeavingOn: await readLastDayBefore(tx, { organizationId, personId }),
    }),
    to: "owns",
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

  toTeach: { read: readToTeach, to: "leads" },

  wrong: {
    read: async ({ db, message, person }) => {
      const note = await db.query.teamsNotes.findFirst({
        where: { answeredAt: { isNull: true }, id: message.about, kind: "wrong", toId: person.id },
        with: { from: { columns: { name: true } } },
      });

      return note
        ? {
            from: note.showsName ? note.from.name : null,
            path: `/courses/notes/${note.id}`,
            words: note.words,
          }
        : null;
    },
    to: "themselves",
  },

  wrongAnswer: {
    read: async ({ db, message, person }) => {
      const note = await db.query.teamsNotes.findFirst({
        where: { answerSeenAt: { isNull: true }, fromId: person.id, id: message.about },
        with: { to: { columns: { name: true } } },
      });

      return note?.answer ? { from: note.to?.name ?? null, words: note.answer } : null;
    },
    to: "themselves",
  },
};
