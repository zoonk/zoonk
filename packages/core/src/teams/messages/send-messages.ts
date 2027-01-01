import "server-only";
import {
  type TeamsCompany,
  type TeamsMessage,
  type TeamsPerson,
  type TransactionClient,
  asc,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { companyDb } from "../access/company-db";
import { matching } from "../access/matching";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { findReach, findTeamsActor, holdsNeed } from "../access/teams-actor";
import { lockPeople } from "../work/_utils/lock-people";
import {
  MOST_UNSURE,
  TELLS_ALL,
  getLastAlive,
  getNextTry,
  markTold,
  settleUnsure,
} from "./end-message";
import { MESSAGE_READERS, type TeamsMessageFacts, type TeamsMessageKind } from "./message-facts";
import { CLOCK, getMessageMoment } from "./owe-message";
import { type Turn, findNewerInvitation, findTurnBeforeIn, makeWayIn } from "./way-in";

const MOST_AT_ONCE = 5000;

/** The one message for whoever isn't there anymore. */
const TO_LEAVERS = "left" satisfies TeamsMessageKind;

export type TeamsEmail = {
  [Kind in TeamsMessageKind]: {
    company: { address: string; color: string | null; logo: string | null; name: string };
    facts: TeamsMessageFacts[Kind];
    id: string;
    kind: Kind;
    locale: string;
    personName: string;
    to: string;
    /** In place of the page it names, for whoever isn't in yet: a press lets them in, and that page is next. */
    wayIn: string | null;
    words: string | null;
    /** What they know once it's taken, for whoever sends it to hand back. */
    workIds: string[];
  };
}[TeamsMessageKind];

/** Of every company, or of one. */
export async function listDueMessages(now: Date, organizationId?: string): Promise<string[]> {
  const due = await everyCompanyDb(db).query.teamsMessages.findMany({
    columns: { id: true },
    limit: MOST_AT_ONCE,
    orderBy: (row) => [asc(row.notBefore), asc(row.id)],
    where: {
      OR: [{ claimedAt: { isNull: true } }, { claimedAt: { lte: getLastAlive(now) } }],
      notBefore: { lte: now },
      sentAt: { isNull: true },
      ...(organizationId && { organizationId }),
    },
  });

  return due.map(({ id }) => id);
}

type Clocked = Parameters<typeof getMessageMoment>[0] & TeamsPerson;

function isKind(kind: string): kind is TeamsMessageKind {
  return kind in MESSAGE_READERS;
}

async function postpone(client: SystemDb, id: string, notBefore: Date): Promise<null> {
  await client
    .update(tables.teamsMessages)
    .set({ notBefore })
    .where(matching.teamsMessages({ id, sentAt: { isNull: true } }));

  return null;
}

async function drop(client: SystemDb, id: string): Promise<null> {
  await client
    .delete(tables.teamsMessages)
    .where(matching.teamsMessages({ id, sentAt: { isNull: true } }));

  return null;
}

/**
 * Null when it isn't true anymore, or when they stopped being who may hear it: somebody who ran the company
 * or led that team when it was owed may not when it leaves.
 */
async function readFacts(
  tx: TransactionClient,
  {
    db: client,
    kind,
    message,
    now,
    person,
  }: {
    db: SystemDb;
    kind: TeamsMessageKind;
    message: TeamsMessage;
    now: Date;
    person: TeamsPerson;
  },
) {
  const reader = MESSAGE_READERS[kind];

  if (reader.to === "themselves") {
    return reader.read({ db: client, message, now, person, tx });
  }

  const { id: personId, organizationId, userId } = person;

  const actor =
    userId && (await findTeamsActor(tx, { clientId: DASHBOARD_CLIENT, organizationId, userId }));

  if (!actor || !holdsNeed(actor, reader.to)) {
    return null;
  }

  const reach = await findReach(tx, actor);

  return reader.read({
    db: companyDb(tx, { organizationId, personId, reach }),
    message,
    now,
    person,
    tx,
  });
}

/** Inside their hours, and nothing beside the one message that brings somebody in. */
async function findTurn(
  client: SystemDb,
  {
    kind,
    message,
    now,
    person,
  }: { kind: TeamsMessageKind; message: TeamsMessage; now: Date; person: Clocked },
): Promise<Turn> {
  const { about, atAnyHour } = message;
  const moment = getMessageMoment(person, { about, after: now, atAnyHour, kind });

  if (!moment || moment > now) {
    return { notBefore: moment ?? new Date(now.getTime() + MS_PER_DAY), status: "wait" };
  }

  if (kind === TO_LEAVERS) {
    return { status: "send" };
  }

  if (kind === "invite" && (await findNewerInvitation(client, { message, now }))) {
    return { status: "drop" };
  }

  return kind === "invite" || MESSAGE_READERS[kind].to !== "themselves"
    ? { status: "send" }
    : findTurnBeforeIn(client, { message, now, person });
}

/** What they have that no message told them of. Whoever gives them more waits for the lock this is read under. */
async function findUntold(client: SystemDb, personId: string): Promise<string[]> {
  const works = await client.query.teamsWorks.findMany({
    columns: { id: true },
    where: { personId, toldAt: { isNull: true } },
  });

  return works.map(({ id }) => id);
}

/** Two at once would both say what neither has told them yet. */
async function isTellingThem(
  client: SystemDb,
  { message: { id, personId }, now }: { message: TeamsMessage; now: Date },
): Promise<boolean> {
  const other = await client.query.teamsMessages.findFirst({
    columns: { id: true },
    where: {
      claimedAt: { gt: getLastAlive(now) },
      id: { ne: id },
      kind: { in: [...TELLS_ALL] },
      personId,
      sentAt: { isNull: true },
    },
  });

  return other !== undefined;
}

function isFree({ claimedAt, sentAt }: TeamsMessage, now: Date): boolean {
  return sentAt === null && (claimedAt === null || claimedAt <= getLastAlive(now));
}

type Claimed = { company: TeamsCompany; message: TeamsMessage; person: Clocked };

/** Everything is read once they're held, so nobody who comes in, leaves or goes away meanwhile hears by how they were. */
async function claim(
  tx: TransactionClient,
  { id, now }: { id: string; now: Date },
): Promise<Claimed | null> {
  const owed = await everyCompanyDb(tx).query.teamsMessages.findFirst({ where: { id } });

  if (!owed) {
    return null;
  }

  const { organizationId, personId } = owed;
  await lockPeople(tx, { organizationId, personIds: [personId] });
  const client = systemDb(tx, organizationId);

  const [message, person, company] = await Promise.all([
    client.query.teamsMessages.findFirst({ where: { id } }),
    client.query.teamsPeople.findFirst({ ...CLOCK, where: { id: personId } }),
    client.query.teamsCompanies.findFirst().then(foundRow),
  ]);

  if (!message || !person || !isFree(message, now)) {
    return null;
  }

  const { kind } = message;

  if ((person.leftOn && kind !== TO_LEAVERS) || company.closedAt || !isKind(kind)) {
    return drop(client, id);
  }

  const unsureTries = message.claimedAt ? message.unsureTries + 1 : 0;

  if (unsureTries >= MOST_UNSURE) {
    await settleUnsure(client, message);
    return null;
  }

  const turn = await findTurn(client, { kind, message, now, person });

  if (turn.status !== "send") {
    return turn.status === "drop" ? drop(client, id) : postpone(client, id, turn.notBefore);
  }

  if (TELLS_ALL.has(kind) && (await isTellingThem(client, { message, now }))) {
    return postpone(client, id, getNextTry(now));
  }

  await client
    .update(tables.teamsMessages)
    .set({ claimedAt: now, unsureTries })
    .where(eq(tables.teamsMessages.id, id));

  return { company, message, person };
}

/**
 * Claims it before it leaves, so two runs never send it at once. Whoever sends it says how that went (`endMessage`,
 * `returnMessage`), and a claim nobody ends is taken up again. Null when there's nothing to send: it waits, or it isn't
 * true anymore and goes.
 */
export function takeMessage({ id, now }: { id: string; now: Date }): Promise<TeamsEmail | null> {
  return db.transaction(async (tx) => {
    const claimed = await claim(tx, { id, now });

    if (!claimed || !isKind(claimed.message.kind)) {
      return null;
    }

    const { company, message, person } = claimed;
    const { kind, organizationId } = claimed.message;
    const client = systemDb(tx, organizationId);

    const [workIds, facts, look] = await Promise.all([
      TELLS_ALL.has(kind) ? findUntold(client, person.id) : [],
      readFacts(tx, { db: client, kind: claimed.message.kind, message, now, person }),
      tx.query.organizations
        .findFirst({ columns: { logo: true, name: true }, where: { id: organizationId } })
        .then(foundRow),
    ]);

    if (!facts) {
      // They gave it to themselves, or somebody else has to teach it: there's nothing for them to hear.
      await (kind === "given" && markTold(client, { toldAt: now, workIds }));
      await client.delete(tables.teamsMessages).where(eq(tables.teamsMessages.id, id));
      return null;
    }

    const wayIn = person.userId ? null : await makeWayIn(client, { messageId: id, now, person });

    if (!person.userId && !wayIn) {
      await client
        .update(tables.teamsMessages)
        .set({ claimedAt: null, notBefore: new Date(now.getTime() + MS_PER_DAY) })
        .where(eq(tables.teamsMessages.id, id));

      return null;
    }

    const locale = [person.language, ...company.languages].find(
      (language) => language !== null && isValidLocale(language),
    );

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its kind's own reader read `facts`.
    return {
      company: { address: company.address, color: company.color, ...look },
      facts,
      id,
      kind,
      locale: locale ?? DEFAULT_LOCALE,
      personName: person.name,
      to: person.email,
      wayIn,
      words: message.words,
      workIds,
    } as TeamsEmail;
  });
}
