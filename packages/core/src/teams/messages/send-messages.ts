import "server-only";
import { type TeamsPerson, type TransactionClient, prisma } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { TEAMS_URL } from "@zoonk/utils/url";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { companyDb } from "../access/company-db";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { findReach, findTeamsActor, holdsNeed } from "../access/teams-actor";
import { MESSAGE_READERS, type TeamsMessageFacts, type TeamsMessageKind } from "./message-facts";
import { CLOCK, getMessageMoment } from "./owe-message";

const MOST_AT_ONCE = 5000;
const RETRY_MINUTES = 15;
const GIVE_UP_DAYS = 3;

/** One message, ready to be put in words. */
export type TeamsEmail = {
  [Kind in TeamsMessageKind]: {
    company: { address: string; color: string | null; logo: string | null; name: string };
    facts: TeamsMessageFacts[Kind];
    id: string;
    kind: Kind;
    locale: string;
    personName: string;
    to: string;
    /** What somebody wrote themselves, in place of the message's own words. */
    words: string | null;
  };
}[TeamsMessageKind];

/** The address of a page of this product, for a link in an email. */
export function getTeamsUrl(path: string): string {
  return new URL(path, process.env.TEAMS_APP_URL ?? TEAMS_URL).toString();
}

/** What may leave now, the longest waiting first. */
export async function listDueMessages(now: Date): Promise<string[]> {
  const due = await everyCompanyDb(prisma).teamsMessage.findMany({
    orderBy: [{ notBefore: "asc" }, { id: "asc" }],
    select: { id: true },
    take: MOST_AT_ONCE,
    where: { notBefore: { lte: now }, sentAt: null },
  });

  return due.map(({ id }) => id);
}

function isKind(kind: string): kind is TeamsMessageKind {
  return kind in MESSAGE_READERS;
}

/** Where the company writes to them, or their own account's address, which the company never sees. */
async function findAddress(
  tx: TransactionClient,
  { email, userId }: { email: string | null; userId: string | null },
): Promise<string | null> {
  if (email || !userId) {
    return email;
  }

  const user = await tx.user.findUnique({ select: { email: true }, where: { id: userId } });
  return user?.email ?? null;
}

async function postpone(db: SystemDb, id: string, notBefore: Date): Promise<null> {
  await db.teamsMessage.updateMany({ data: { notBefore }, where: { id, sentAt: null } });
  return null;
}

async function drop(db: SystemDb, id: string): Promise<null> {
  await db.teamsMessage.deleteMany({ where: { id, sentAt: null } });
  return null;
}

/**
 * What a message says today. Null when it isn't true anymore, or when they stopped being who may hear it: somebody
 * who ran the company or led that team when it was owed may not when it leaves.
 */
async function readFacts(
  tx: TransactionClient,
  {
    db,
    kind,
    message,
    now,
    person,
  }: {
    db: SystemDb;
    kind: TeamsMessageKind;
    message: TeamsRow<"TeamsMessage">;
    now: Date;
    person: TeamsPerson;
  },
) {
  const reader = MESSAGE_READERS[kind];

  if (reader.to === "themselves") {
    return reader.read({ db, message, now, person });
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
  });
}

/**
 * Reads a message as it is now and marks it sent before it leaves, so two runs never send it twice. Null when
 * there's nothing to send: it waits for their hours, or it isn't true anymore and goes.
 */
export function takeMessage({ id, now }: { id: string; now: Date }): Promise<TeamsEmail | null> {
  return prisma.$transaction(async (tx) => {
    const found = await everyCompanyDb(tx).teamsMessage.findFirst({
      include: { person: { include: CLOCK } },
      where: { id, sentAt: null },
    });

    if (!found) {
      return null;
    }

    const { person, ...message } = found;
    const { kind, organizationId } = message;
    const db = systemDb(tx, organizationId);
    const to = await findAddress(tx, person);

    if (person.leftOn || person.company.closedAt || !to || !isKind(kind)) {
      return drop(db, id);
    }

    const moment = getMessageMoment(person, now);

    if (!moment || moment > now) {
      return postpone(db, id, moment ?? new Date(now.getTime() + MS_PER_DAY));
    }

    const { count } = await db.teamsMessage.updateMany({
      data: { sentAt: now },
      where: { id, sentAt: null },
    });

    if (count === 0) {
      return null;
    }

    const [facts, company, look] = await Promise.all([
      readFacts(tx, { db, kind, message, now, person }),
      db.teamsCompany.findFirstOrThrow(),
      tx.organization.findUniqueOrThrow({
        select: { logo: true, name: true },
        where: { id: organizationId },
      }),
    ]);

    if (!facts) {
      await db.teamsMessage.deleteMany({ where: { id } });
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
      to,
      words: message.words,
    } as TeamsEmail;
  });
}

/** The mail service refused it: it tries again on a later run, for a few days. */
export async function returnMessage({ id, now }: { id: string; now: Date }): Promise<void> {
  const message = await everyCompanyDb(prisma).teamsMessage.findFirst({ where: { id } });

  if (!message) {
    return;
  }

  const db = systemDb(prisma, message.organizationId);

  if (now.getTime() - message.day.getTime() > GIVE_UP_DAYS * MS_PER_DAY) {
    await db.teamsMessage.deleteMany({ where: { id } });

    reportFailure("A company's message was refused for days, so it was dropped", {
      details: { kind: message.kind },
    });

    return;
  }

  await db.teamsMessage.updateMany({
    data: { notBefore: new Date(now.getTime() + RETRY_MINUTES * MS_PER_MINUTE), sentAt: null },
    where: { id },
  });
}
