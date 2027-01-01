import "server-only";
import {
  type TeamsMessage,
  type TeamsPerson,
  type TransactionClient,
  asc,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { companyDb } from "../access/company-db";
import { matching } from "../access/matching";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { findReach, findTeamsActor, holdsNeed } from "../access/teams-actor";
import { lockPeople } from "../work/_utils/lock-people";
import { MESSAGE_READERS, type TeamsMessageFacts, type TeamsMessageKind } from "./message-facts";
import { CLOCK, getMessageMoment } from "./owe-message";
import { type Turn, findNewerInvitation, findTurnBeforeIn, makeWayIn } from "./way-in";

/** They say everything somebody has that nobody told them of. */
const TELLS_ALL: ReadonlySet<string> = new Set<TeamsMessageKind>(["given", "invite"]);

const MOST_AT_ONCE = 5000;
const RETRY_MINUTES = 15;
const GIVE_UP_DAYS = 3;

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
  };
}[TeamsMessageKind];

/** Of every company, or of one. */
export async function listDueMessages(now: Date, organizationId?: string): Promise<string[]> {
  const due = await everyCompanyDb(db).query.teamsMessages.findMany({
    columns: { id: true },
    limit: MOST_AT_ONCE,
    orderBy: (row) => [asc(row.notBefore), asc(row.id)],
    where: {
      notBefore: { lte: now },
      sentAt: { isNull: true },
      ...(organizationId && { organizationId }),
    },
  });

  return due.map(({ id }) => id);
}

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
  }: {
    kind: TeamsMessageKind;
    message: TeamsMessage;
    now: Date;
    person: Parameters<typeof getMessageMoment>[0] & TeamsPerson;
  },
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

async function markTold(
  client: SystemDb,
  { now, personId }: { now: Date; personId: string },
): Promise<void> {
  await client
    .update(tables.teamsWorks)
    .set({ toldAt: now })
    .where(matching.teamsWorks({ personId, toldAt: { isNull: true } }));
}

/**
 * Marks it sent before it leaves, so two runs never send it twice. Null when there's nothing to send: it
 * waits for their hours, or it isn't true anymore and goes.
 */
export function takeMessage({ id, now }: { id: string; now: Date }): Promise<TeamsEmail | null> {
  return db.transaction(async (tx) => {
    const found = await everyCompanyDb(tx).query.teamsMessages.findFirst({
      where: { id, sentAt: { isNull: true } },
      with: { person: { ...CLOCK } },
    });

    if (!found) {
      return null;
    }

    const { person, ...message } = found;
    const { kind, organizationId } = message;
    const client = systemDb(tx, organizationId);

    const isLeaving = kind === TO_LEAVERS;

    const here = await client.query.teamsPeople.findFirst({
      columns: { id: true },
      where: { id: person.id, leftOn: { isNull: true } },
    });

    if ((!here && !isLeaving) || person.company.closedAt || !isKind(kind)) {
      return drop(client, id);
    }

    const turn = await findTurn(client, { kind, message, now, person });

    if (turn.status !== "send") {
      return turn.status === "drop" ? drop(client, id) : postpone(client, id, turn.notBefore);
    }

    // What somebody is given meanwhile is in this one, or finds it sent and owes another (`oweGiven`).
    if (TELLS_ALL.has(kind)) {
      await lockPeople(tx, { organizationId, personIds: [person.id] });
    }

    const count =
      (
        await client
          .update(tables.teamsMessages)
          .set({ sentAt: now })
          .where(matching.teamsMessages({ id, sentAt: { isNull: true } }))
      ).rowCount ?? 0;

    if (count === 0) {
      return null;
    }

    const [facts, company, look] = await Promise.all([
      readFacts(tx, { db: client, kind, message, now, person }),
      client.query.teamsCompanies.findFirst().then(foundRow),
      tx.query.organizations
        .findFirst({ columns: { logo: true, name: true }, where: { id: organizationId } })
        .then(foundRow),
    ]);

    const wayIn =
      facts && !person.userId ? await makeWayIn(client, { messageId: id, now, person }) : null;

    const leaves = facts !== null && (person.userId !== null || wayIn !== null);

    // With nothing to say of it, they know all there is to know.
    if (kind === "given" || (leaves && TELLS_ALL.has(kind))) {
      await markTold(client, { now, personId: person.id });
    }

    if (!leaves) {
      await client.delete(tables.teamsMessages).where(eq(tables.teamsMessages.id, id));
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
    } as TeamsEmail;
  });
}

export async function returnMessage({ id, now }: { id: string; now: Date }): Promise<void> {
  const message = await everyCompanyDb(db).query.teamsMessages.findFirst({ where: { id } });

  if (!message) {
    return;
  }

  const client = systemDb(db, message.organizationId);

  if (now.getTime() - message.day.getTime() > GIVE_UP_DAYS * MS_PER_DAY) {
    await client.delete(tables.teamsMessages).where(eq(tables.teamsMessages.id, id));

    reportFailure("A company's message was refused for days, so it was dropped", {
      details: { kind: message.kind },
    });

    return;
  }

  await db.transaction(async (tx) => {
    const { kind, organizationId, personId, sentAt } = message;
    const inWrite = systemDb(tx, organizationId);

    if (sentAt && TELLS_ALL.has(kind)) {
      await lockPeople(tx, { organizationId, personIds: [personId] });

      await inWrite
        .update(tables.teamsWorks)
        .set({ toldAt: null })
        .where(matching.teamsWorks({ personId, toldAt: { eq: sentAt } }));
    }

    await inWrite
      .update(tables.teamsMessages)
      .set({ notBefore: new Date(now.getTime() + RETRY_MINUTES * MS_PER_MINUTE), sentAt: null })
      .where(eq(tables.teamsMessages.id, id));
  });
}
