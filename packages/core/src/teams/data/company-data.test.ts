import { del, list } from "@vercel/blob";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getUserBlobFolders } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyEvent, createFakeStripe } from "../../_test-utils/fake-stripe";
import { answerBilling } from "../../brands/billing/answer-billing";
import { billingAskSchema } from "../../brands/billing/billing-ask";
import {
  handleCompanyEvent,
  reconcileCompanyBill,
} from "../../brands/billing/handle-company-event";
import { removeStoredFiles } from "../../files/delete-stored-files";
import { listFollowUps } from "../../follow-ups/follow-up-rows";
import { sheetOf } from "../_test-utils/files-of";
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runTeamsCapability } from "../access/run-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { listUnpaidOpened } from "../money/_utils/opened-by";
import { closeCompany, openAgain } from "./close-company";
import { deleteCompany } from "./delete-company";
import { listCourseWords, listEveryProof } from "./take-out";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

let fake: ReturnType<typeof createFakeStripe>;

async function makePayingWorld() {
  const world = await makeTeamsWorld({ isPaid: false });
  const { organizationId } = world;
  const customer = `cus_${organizationId}`;

  await db
    .update(tables.organizations)
    .set({ stripeCustomerId: customer })
    .where(eq(tables.organizations.id, organizationId));

  const { id } = fake.addSubscription({
    customer,
    organizationId,
    startsAt: new Date(Date.now() - 10 * MS_PER_DAY),
  });

  fake.set("subscriptions", id, {
    currency: "usd",
    metadata: { kind: "company", organizationId, personCents: "500" },
  });

  await handleCompanyEvent(companyEvent("subscription", id));
  return world;
}

function remove({ address, as }: TeamsWorld, name = "Finch Home") {
  return as("victor", () => deleteCompany({ company: address, name }));
}

/** What the run that follows a write does with what it owes. */
async function removeOwed(userId: string): Promise<void> {
  const owed = await listFollowUps(userId);

  await Promise.all(
    owed.flatMap((followUp) =>
      followUp.kind === "removeFiles" ? [removeStoredFiles(followUp.input)] : [],
    ),
  );
}

/** Read from the database's own constraints, so a new table is here without anybody adding it. */
async function countWhatNamesIt(organizationId: string): Promise<Record<string, number>> {
  const dataTables = (
    await db.execute<{ column: string; table: string }>(sql`
    SELECT constraints.conrelid::regclass::text AS "table", columns.attname AS "column"
    FROM pg_constraint constraints
    JOIN pg_attribute columns
      ON columns.attrelid = constraints.conrelid AND columns.attnum = constraints.conkey[1]
    WHERE constraints.contype = 'f' AND constraints.confrelid = 'organizations'::regclass`)
  ).rows;

  const counted = await Promise.all(
    dataTables.map(async ({ column, table }) => {
      const {
        rows: [row],
      } = await db.execute<{ rows: number }>(sql`
        SELECT count(*)::int AS rows FROM ${sql.identifier(table)}
        WHERE ${sql.identifier(column)} = ${organizationId}::uuid`);

      return [table, row?.rows ?? 0] as const;
    }),
  );

  expect(counted.length).toBeGreaterThan(20);

  return Object.fromEntries(counted.filter(([, rows]) => rows > 0));
}

describe("a company's data", () => {
  beforeEach(async () => {
    await setMoney();
    fake = createFakeStripe();
    stripe.client = fake.client;
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false });
  });

  it("gives every course word for word and every proof, corrected ones included", async () => {
    const world = await makeTeamsWorld();

    const take = (capability: typeof listCourseWords | typeof listEveryProof) =>
      world.as("maya", () => runTeamsCapability({ capability, company: world.address, sent: {} }));

    const { course } = listCourseWords.output.parse(
      Reflect.get(await take(listCourseWords), "data"),
    );

    expect(course?.lessons.join("\n")).toContain("The day decides");

    const { next, proofs } = listEveryProof.output.parse(
      Reflect.get(await take(listEveryProof), "data"),
    );

    expect(next).toBeNull();
    expect(proofs).toHaveLength(await world.db.$count(tables.teamsProofs));
    expect(proofs.map(({ corrected }) => corrected)).toContain("The whole name");
    expect(proofs.map(({ name }) => name)).toStrictEqual(proofs.map(({ name }) => name).toSorted());
    expect(proofs.filter(({ isReplaced }) => isReplaced)).toHaveLength(1);
  });

  it("ends its plan that day when it closes, keeps everything, and opens again", async () => {
    const world = await makePayingWorld();
    const { address: company, organizationId } = world;

    await expect(world.as("maya", () => closeCompany(company))).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await expect(world.as("victor", () => closeCompany(company))).resolves.toMatchObject({
      status: "ready",
    });

    expect(fake.rows.subscriptions).toMatchObject([{ status: "canceled" }]);
    await expect(hasLivePlan(organizationId)).resolves.toBe(false);
    await expect(world.db.$count(tables.teamsProofs)).resolves.toBeGreaterThan(0);

    await world.as("victor", () =>
      runTeamsCapability({ capability: openAgain, company, sent: {} }),
    );

    await expect(world.db.query.teamsCompanies.findFirst().then(foundRow)).resolves.toMatchObject({
      closedAt: null,
    });
  });

  it("leaves a contract for our team to end", async () => {
    const world = await makeTeamsWorld();

    await expect(world.as("victor", () => closeCompany(world.address))).resolves.toStrictEqual({
      reason: "contract",
      status: "refused",
    });
  });

  it("deletes everything but its bills, once it closed, its last bill is out and an owner wrote its name", async () => {
    const world = await makePayingWorld();
    const { db: database, organizationId, people } = world;

    await database
      .insert(tables.teamsProofs)
      .values({
        code: organizationId,
        doneOn: new Date(),
        keepUntil: new Date("2099-01-01"),
        personId: people.nina.id,
        personName: "Nina Park",
        source: "here",
        title: "Fire safety",
      });

    await database
      .insert(tables.teamsHistories)
      .values({
        after: { has: true },
        by: "person",
        personName: "Maya Torres",
        what: "changeLogo",
      });

    await database
      .insert(tables.teamsHistories)
      .values({ by: "person", personId: people.victor.id, what: "openCompany" });

    const file = `https://store.private.blob.vercel-storage.com/teams/${organizationId}/sheet.jpg`;

    vi.mocked(list).mockImplementation(async (options) => ({
      blobs: (options?.prefix === `teams/${organizationId}/` ? [{ url: file }] : []) as Awaited<
        ReturnType<typeof list>
      >["blobs"],
      hasMore: false,
    }));

    await expect(remove(world)).resolves.toStrictEqual({ reason: "open", status: "refused" });

    await world.as("victor", () => closeCompany(world.address));

    // Whatever Stripe's event does, the hourly run does too.
    await reconcileCompanyBill(organizationId);

    const bills = await db.$count(
      tables.brandPeriods,
      eq(tables.brandPeriods.organizationId, organizationId),
    );

    expect(bills).toBe(1);

    await expect(remove(world, "Finch")).resolves.toStrictEqual({
      reason: "name",
      status: "refused",
    });

    await expect(
      world.as("maya", () => deleteCompany({ company: world.address, name: "Finch Home" })),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await expect(remove(world)).resolves.toStrictEqual({ data: {}, status: "ready" });
    expect(vi.mocked(del)).not.toHaveBeenCalled();

    await removeOwed(people.victor.userId);

    await expect(countWhatNamesIt(organizationId)).resolves.toStrictEqual({ brand_periods: bills });

    // It never paid, so what it used still counts for whoever opened it.
    const { userId } = people.victor;

    await expect(listUnpaidOpened(db, [userId])).resolves.toStrictEqual(
      new Map([[userId, [organizationId]]]),
    );

    // Their logos were on public addresses, in a folder of the store that isn't private.
    expect(vi.mocked(list).mock.calls).toContainEqual([
      { limit: 1000, prefix: `teams/${organizationId}/` },
    ]);

    const [proofs, parts, runs, history] = await Promise.all([
      database.$count(tables.teamsProofs),
      database.$count(tables.teamsOwnParts),
      database.$count(tables.practiceRuns),
      database.$count(tables.teamsHistories),
    ]);

    expect({ history, parts, proofs, runs }).toStrictEqual({
      history: 0,
      parts: 0,
      proofs: 0,
      runs: 0,
    });

    expect(vi.mocked(del).mock.calls.flatMap(([urls]) => urls)).toContain(file);

    const folders = vi.mocked(list).mock.calls.map(([options]) => options?.prefix);

    expect(folders).toStrictEqual(expect.arrayContaining(getUserBlobFolders(organizationId)));
  });

  it("is gone at once when its files can't go yet, and they still go later", async () => {
    const world = await makePayingWorld();
    const { address: company, organizationId, people } = world;
    const { userId } = people.victor;
    const [sheet, logo] = [sheetOf(organizationId), "https://store.public.example/logo.webp"];

    await world.db
      .insert(tables.teamsHistories)
      .values({
        after: { has: true },
        by: "person",
        personName: "Maya Torres",
        what: "changeLogo",
      });

    await world.as("victor", () => closeCompany(company));
    await reconcileCompanyBill(organizationId);

    const stored = new Set([sheet, logo]);
    let isDown = true;

    vi.mocked(del).mockImplementation(async (urls) => {
      [urls].flat().forEach((url) => stored.delete(url));
    });

    vi.mocked(list).mockImplementation(async (options) => {
      const isPublic = options?.prefix === `teams/${organizationId}/` && !("storeId" in options);

      if (isPublic && isDown) {
        throw new Error("The public store is down");
      }

      const [url] = isPublic ? [logo] : [sheet];

      return {
        blobs: (options?.prefix === `teams/${organizationId}/` && stored.has(url)
          ? [{ url }]
          : []) as Awaited<ReturnType<typeof list>>["blobs"],
        hasMore: false,
      };
    });

    await expect(remove(world)).resolves.toStrictEqual({ data: {}, status: "ready" });

    await expect(
      world.as("victor", () => runTeamsCapability({ capability: openAgain, company, sent: {} })),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(removeOwed(userId)).rejects.toThrow("The public store is down");

    isDown = false;
    await removeOwed(userId);

    expect(stored).toStrictEqual(new Set());
  });

  it("waits for the last bill before it deletes anything", async () => {
    const world = await makeTeamsWorld({ isPaid: false });
    await startPaying(world);

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, world.organizationId));

    await world.db.update(tables.teamsCompanies).set({ closedAt: new Date() });

    await expect(remove(world)).resolves.toStrictEqual({ reason: "bill", status: "refused" });
    await expect(world.db.$count(tables.teamsPeople)).resolves.toBeGreaterThan(0);
  });
});
