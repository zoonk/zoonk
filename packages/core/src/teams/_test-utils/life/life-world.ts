import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { ownInvoiceEvent } from "../../../_test-utils/fake-stripe";
import { handleCompanyEvent } from "../../../brands/billing/handle-company-event";
import { type TeamsCapability } from "../../access/define-teams-capability";
import { runTeamsCapability } from "../../access/run-teams-capability";
import { closeCompany } from "../../data/close-company";
import { joinByDomain, joinWithLink } from "../../joining/ask-to-join";
import { acceptInvitation } from "../../joining/invitation";
import { listCompaniesToOpen } from "../../joining/let-in";
import { movePeople } from "../../joining/move-people";
import { digestToken } from "../../joining/tokens";
import { letWaitingIn } from "../../people/let-waiting-in";
import { closeLastDays } from "../../today/company-day";
import { makeOwner } from "../act-as-owner";
import { deleteAccount } from "../delete-account";
import { type OwnerCase } from "../owner-cases";
import { makePlanWorld } from "../plan-world";
import { provenUser, signedInAs } from "../sign-in";
import { makeLessons } from "./lesson-world";

const INVITED_DAYS = 14;

const setBan = (userId: string, isBanned: boolean) =>
  db.update(tables.users).set({ banned: isBanned }).where(eq(tables.users.id, userId));

/** A company moved only through what a person, our team, Stripe or our jobs really call. */
export async function makeLifeWorld(attrs: { since: string; timeZone: string }) {
  const plan = await makePlanWorld({ people: ["Ada"], ...attrs });
  const { address, db: client, organizationId } = plan;
  const emailDomain = `${organizationId}.example`;
  const users = new Map([["Ada", plan.ownerId]]);
  const toEmail = (name: string) => `${name.toLowerCase().replaceAll(" ", ".")}@${emailDomain}`;

  await Promise.all([
    client.update(tables.teamsCompanies).set({ emailDomain }),
    client.update(tables.teamsPeople).set({ email: toEmail("Ada") }),
    db
      .update(tables.users)
      .set({ email: toEmail("Ada"), emailVerified: true })
      .where(eq(tables.users.id, plan.ownerId)),
  ]);

  const getUser = async (name: string): Promise<string> => {
    const known = users.get(name);

    if (known) {
      return known;
    }

    const { id } = await provenUser({ email: toEmail(name), name });
    users.set(name, id);
    return id;
  };

  const as = async <T>(name: string, run: () => Promise<T>): Promise<T> =>
    signedInAs(await getUser(name), run);

  const press = (name: string, capability: TeamsCapability, sent: object) =>
    as(name, () => runTeamsCapability({ capability, company: address, sent }));

  const readPlaces = () =>
    client.query.teamsPeople.findMany({
      columns: {
        approvedAt: true,
        firstDay: true,
        id: true,
        leavesOn: true,
        name: true,
        role: true,
      },
      where: { leftOn: { isNull: true } },
      with: { stays: { columns: { id: true }, where: { toDay: { isNull: true } } } },
    });

  return {
    ...plan,
    ...makeLessons(organizationId),
    as,
    closeAs: (name: string) => as(name, () => closeCompany(address)),
    deleteAccount: async (name: string, how: OwnerCase["deletion"]) =>
      deleteAccount(await getUser(name), how),
    emailOf: toEmail,
    findId: async (name: string): Promise<string> =>
      (await client.query.teamsPeople.findFirst({ columns: { id: true }, where: { name } }))?.id ??
      randomUUID(),
    forget: () =>
      db
        .delete(tables.teamsCompanies)
        .where(eq(tables.teamsCompanies.organizationId, organizationId)),
    joinByDomain: (name: string, typed: string) =>
      as(name, () => joinByDomain({ address, locale: "en", name: typed })),
    joinWithLink: (name: string, { token, typed }: { token: string; typed: string }) =>
      as(name, () => joinWithLink({ locale: "en", name: typed, token })),
    /** When the page that "Add a card" leads to was made, which can be one from before. */
    leavePage: async (): Promise<Date | null> => {
      const url = await plan.openPage();
      const page = plan.fake.rows.checkouts.find((one) => one.url === url);
      return page ? new Date(Number(page.created) * MS_PER_SECOND) : null;
    },
    /** What each card that's over was asked for since: the bill, and which of its months are on it. */
    listLastBills: () => {
      const { items, subscriptions } = plan.fake.rows;

      const over = new Set(
        subscriptions
          .filter((one) => one.ended_at !== null)
          .map((one) => String(one.default_payment_method)),
      );

      const lines = items.flatMap(({ amount, invoice, period }) => {
        const bill = plan.fake.rows.invoices.find(({ id }) => id === invoice);
        const method = String(bill?.default_payment_method);

        return bill && over.has(method) && Number(amount) > 0
          ? [{ id: bill.id, month: `${method} ${JSON.stringify(period)}` }]
          : [];
      });

      return [...Map.groupBy(lines, ({ id }) => id)].map(([id, own]) => ({
        id,
        months: [...new Set(own.map(({ month }) => month))],
      }));
    },
    /** What the email with their invitation would have brought them. */
    openInvitation: async (name: string, typed: string) => {
      const token = randomUUID();

      await client
        .update(tables.teamsPeople)
        .set({
          inviteDigest: digestToken(token),
          inviteEndsAt: addDays(new Date(), INVITED_DAYS),
          inviteUsedAt: null,
        })
        .where(eq(tables.teamsPeople.name, typed));

      return as(name, () => acceptInvitation(token, "en"));
    },
    /** Bills that were refused and paid later, whoever heard. */
    paid: new Set<string>(),
    press,
    readAs: async (name: string) => {
      const { readAi, readBill } = makeOwner({
        company: address,
        organizationId,
        ownerId: await getUser(name),
      });

      return { readAi, readBill };
    },
    readPlaces: async () =>
      (await readPlaces())
        .map(({ approvedAt, firstDay, leavesOn, name, role, stays }) => ({
          first: firstDay && toIsoDay(firstDay),
          isIn: stays.length > 0,
          isYes: approvedAt !== null,
          last: leavesOn && toIsoDay(leavesOn),
          name,
          role,
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    /** At four in the morning. */
    runDawn: () => closeLastDays({ now: new Date(), organizationId }),
    /** Every quarter of an hour, in every company that has somebody to let in. */
    runDoor: async () => {
      const companies = await listCompaniesToOpen(new Date());

      if (companies.includes(organizationId)) {
        await letWaitingIn(organizationId);
      }
    },
    runList: async (listId: string) => {
      let isDone = false;

      while (!isDone) {
        // oxlint-disable-next-line no-await-in-loop -- Each goes on from the one before.
        ({ isDone } = await movePeople({ listId, organizationId }));
      }
    },
    setBan: async (name: string, isBanned: boolean) => setBan(await getUser(name), isBanned),
    setBill: async (
      id: string,
      { isHeard, state }: { isHeard: boolean; state: Record<string, unknown> },
    ) => {
      plan.fake.set("invoices", id, {
        status_transitions: { finalized_at: Math.floor(Date.now() / MS_PER_SECOND) },
        ...state,
      });

      if (isHeard) {
        await handleCompanyEvent(ownInvoiceEvent(id));
      }
    },
    setClock: (day: string, minute: number) => plan.at(day, (minute * MS_PER_MINUTE) / MS_PER_HOUR),
    useList: async (listId: string) =>
      foundRow(await client.query.teamsImports.findFirst({ where: { id: listId } })),
  };
}

export type LifeWorld = Awaited<ReturnType<typeof makeLifeWorld>>;
