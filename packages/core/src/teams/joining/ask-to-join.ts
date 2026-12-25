import "server-only";
import { type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { dropNullCharacters } from "@zoonk/utils/string";
import { io } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { writeZoonkHistory } from "../access/history";
import { matching } from "../access/matching";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { openClosed } from "../money/_utils/teams-bill-settings";
import { findWhoCanAct } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";
import { becomeOwner } from "../people/become-owner";
import { isClosedOnceSettled } from "../people/keep-owned";
import { type OpenedStay, openStay } from "../people/stays";
import { countEarlier } from "../work/count-earlier";
import { findByDomain } from "./_utils/find-by-domain";
import { openLink } from "./_utils/links";
import { findWhoAnswers } from "./_utils/people-who-answer";
import { type Account, readAccount } from "./_utils/read-account";
import { digestToken } from "./tokens";

const MAX_NAME = 80;

const ASKED_TODAY = "joining";

/**
 * `in`: they work there now. `waits`: somebody has to say yes, or a day or a plan has to come. `ended`: the link
 * did, or it brought everybody it was for.
 */
export type Joined =
  | { address: string; status: "in" }
  | { companyId: string; status: "waits" }
  | { status: "ended" | "nameNeeded" | "unauthorized" };

type Asking = {
  account: Account;
  groupId?: string | null;
  linkId?: string | null;
  locale: SupportedLocale;
  maxPeople?: number | null;
  name: string;
  now: Date;
  organizationId: string;
};

export async function toJoined(
  tx: TransactionClient,
  { opened, organizationId }: { opened: OpenedStay; organizationId: string },
): Promise<Extract<Joined, { status: "in" | "waits" }>> {
  if (opened !== "opened") {
    return { companyId: organizationId, status: "waits" };
  }

  const { address } = foundRow(
    await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
      columns: { address: true },
    }),
  );

  return { address, status: "in" };
}

/** They get in without a yes: the company named them itself. */
async function findListed(
  tx: TransactionClient,
  { account, now, organizationId }: Pick<Asking, "account" | "now" | "organizationId">,
) {
  const client = systemDb(tx, organizationId);

  const mine = await client.query.teamsPeople.findFirst({
    where: { leftOn: { isNull: true }, userId: account.id },
  });

  if (mine || !account.isEmailProven) {
    return mine;
  }

  const [listed] = await client
    .update(tables.teamsPeople)
    .set({ userId: account.id })
    .where(
      matching.teamsPeople({
        approvedAt: { isNotNull: true },
        email: account.email,
        leftOn: { isNull: true },
        userId: { isNull: true },
      }),
    )
    .returning();

  if (!listed) {
    return null;
  }

  await countEarlier(tx, { now, organizationId, personId: listed.id, userId: account.id });
  return listed;
}

async function join(
  tx: TransactionClient,
  {
    account,
    groupId = null,
    linkId = null,
    locale,
    maxPeople = null,
    name,
    now,
    organizationId,
  }: Asking,
): Promise<Joined> {
  const client = systemDb(tx, organizationId);
  const listed = await findListed(tx, { account, now, organizationId });

  if (listed) {
    const opened = await openStay(tx, { now, organizationId, personId: listed.id });
    return toJoined(tx, { opened, organizationId });
  }

  const brought = linkId
    ? await client.$count(
        tables.teamsPeople,
        matching.teamsPeople({ leftOn: { isNull: true }, linkId }),
      )
    : 0;

  if (maxPeople !== null && brought >= maxPeople) {
    return { status: "ended" };
  }

  const given = dropNullCharacters(name).trim().slice(0, MAX_NAME);

  if (!given) {
    return { status: "nameNeeded" };
  }

  // The company never sees the address of an account somebody made themselves.
  const person = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({ language: locale, linkId, name: given, userId: account.id })
      .returning(),
  );

  if (groupId) {
    const { today } = await readToday(client, now);

    await client
      .insert(tables.teamsGroupPeople)
      .values({ groupId, joinedOn: today, personId: person.id });
  }

  await oweMessages(tx, {
    about: ASKED_TODAY,
    kind: "asked",
    personIds: await findWhoAnswers(client, groupId),
  });

  return { companyId: organizationId, status: "waits" };
}

function changed(organizationId: string, account: Account) {
  revalidateCacheTags([getTeamsTag(organizationId), getUserSessionCacheTag(account.id)]);
}

async function findLink(token: string, now: Date) {
  return everyCompanyDb(db)
    .query.teamsLinks.findFirst({
      where: {
        company: { closedAt: { isNull: true } },
        digest: digestToken(token),
        kind: "join",
        ...openLink(now),
      },
      with: { company: { columns: { color: true } } },
    })
    .then((row) => row ?? null);
}

/** All a stranger with a link learns: whose it is. Null once it ended, like one that never was. */
export async function readJoinLink(
  token: string,
): Promise<{ company: { color: string | null; logo: string | null; name: string } } | null> {
  await io();
  const link = await findLink(token, new Date());

  const organization =
    link &&
    (await db.query.organizations.findFirst({
      columns: { logo: true, name: true },
      where: { id: link.organizationId },
    }));

  return organization ? { company: { color: link.company.color, ...organization } } : null;
}

/** Nothing of the company opens before somebody says yes. */
export async function joinWithLink({
  locale,
  name,
  token,
}: {
  locale: SupportedLocale;
  name: string;
  token: string;
}): Promise<Joined> {
  const [account, link] = await Promise.all([readAccount(), findLink(token, new Date())]);

  if (!account) {
    return { status: "unauthorized" };
  }

  if (!link) {
    return { status: "ended" };
  }

  const { groupId, id: linkId, maxPeople, organizationId } = link;

  const joined = await db.transaction(async (tx): Promise<Joined> =>
    (await isClosedOnceSettled(tx, organizationId))
      ? { status: "ended" }
      : join(tx, {
          account,
          groupId,
          linkId,
          locale,
          maxPeople,
          name,
          now: new Date(),
          organizationId,
        }),
  );

  changed(organizationId, account);
  return joined;
}

/**
 * One that closed since every account of whoever ran it is gone, and never for somebody the company took out. An
 * account that's stopped for a while still counts.
 */
async function isAbandoned(
  tx: TransactionClient,
  { account, organizationId }: Pick<Asking, "account" | "organizationId">,
): Promise<boolean> {
  const door = systemDb(tx, organizationId);

  const [whoRuns, takenOut] = await Promise.all([
    findWhoCanAct(tx, { organizationIds: [organizationId], roles: ["owns", "runs"] }),
    door.$count(
      tables.teamsPeople,
      matching.teamsPeople({
        OR: [{ userId: account.id }, { email: account.email }],
        leftOn: { isNotNull: true },
      }),
    ),
  ]);

  return whoRuns.length + takenOut === 0;
}

/**
 * They come in as anybody does, open it again and own it in the same write, so nobody is left with a company they can't
 * get into. Nothing of the plan it had is left: closing ended it.
 */
async function takeOver(tx: TransactionClient, asking: Asking): Promise<Joined> {
  const { account, now, organizationId } = asking;
  const client = systemDb(tx, organizationId);
  const asked = await join(tx, asking);

  if (asked.status === "nameNeeded") {
    return asked;
  }

  await openClosed(client, now);

  const { id: personId, name } = foundRow(
    await client.query.teamsPeople.findFirst({
      where: { leftOn: { isNull: true }, userId: account.id },
    }),
  );

  if (!(await becomeOwner(tx, { now, organizationId, personId }))) {
    throw new Error("Whoever opened a company again can't act as its owner, so nothing changed");
  }

  await writeZoonkHistory(tx, {
    entry: {
      aboutId: personId,
      after: { name, role: "owns" },
      before: null,
      what: "ownerByDomain",
    },
    organizationId,
  });

  return toJoined(tx, { opened: "opened", organizationId });
}

/**
 * When nobody's left to run the company, the domain is what says whose it is, so whoever has it opens it
 * again as its owner.
 */
export async function joinByDomain({
  address,
  locale,
  name,
}: {
  address: string;
  locale: SupportedLocale;
  name: string;
}): Promise<Joined> {
  const account = await readAccount();

  if (!account) {
    return { status: "unauthorized" };
  }

  const [company] = await findByDomain(db, { address, workDomain: account.workDomain });

  if (!company) {
    return { status: "ended" };
  }

  const { organizationId } = company;

  const joined = await db.transaction(async (tx): Promise<Joined> => {
    const isClosed = await isClosedOnceSettled(tx, organizationId);
    const asking = { account, locale, name, now: new Date(), organizationId };

    if (!isClosed) {
      return join(tx, asking);
    }

    return (await isAbandoned(tx, asking)) ? takeOver(tx, asking) : { status: "ended" };
  });

  changed(organizationId, account);
  return joined;
}
