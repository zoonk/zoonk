import { del, list } from "@vercel/blob";
import { prisma } from "@zoonk/db";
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
import { setMoney, startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runTeamsCapability } from "../access/run-teams-capability";
import { hasLivePlan } from "../has-live-plan";
import { listUnpaidOpened } from "../money/_utils/opened-by";
import { closeCompany, openAgain } from "./close-company";
import { deleteCompany } from "./delete-company";
import { listCourseWords, listEveryProof } from "./take-out";

const stripe = vi.hoisted(() => ({ client: {} as Record<string, unknown> }));

// Stripe is an external service; what we keep of it is real.
vi.mock("@zoonk/auth/stripe/client", () => ({
  stripeClient: new Proxy({}, { get: (_, key: string) => stripe.client[key] }),
}));

// The API answers in its own process.
vi.mock("../../follow-ups/ask-api", () => ({
  askApi: async ({ input }: { input: unknown }) => answerBilling(billingAskSchema.parse(input)),
}));

let fake: ReturnType<typeof createFakeStripe>;

/** Finch Home, ten days into a month it pays by card. */
async function makePayingWorld() {
  const world = await makeTeamsWorld({ isPaid: false });
  const { organizationId } = world;
  const customer = `cus_${organizationId}`;

  await prisma.organization.update({
    data: { stripeCustomerId: customer },
    where: { id: organizationId },
  });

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

/** Every table the database itself ties to an organization, with how many rows of this one are left. */
async function countWhatNamesIt(organizationId: string): Promise<Record<string, number>> {
  const tables = await prisma.$queryRaw<{ column: string; table: string }[]>`
    SELECT constraints.conrelid::regclass::text AS "table", columns.attname AS "column"
    FROM pg_constraint constraints
    JOIN pg_attribute columns
      ON columns.attrelid = constraints.conrelid AND columns.attnum = constraints.conkey[1]
    WHERE constraints.contype = 'f' AND constraints.confrelid = 'organizations'::regclass`;

  const counted = await Promise.all(
    tables.map(async ({ column, table }) => {
      const [row] = await prisma.$queryRawUnsafe<{ rows: number }[]>(
        `SELECT count(*)::int AS rows FROM ${table} WHERE ${column} = $1::uuid`,
        organizationId,
      );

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
    expect(proofs).toHaveLength(await world.db.teamsProof.count());
    expect(proofs.map(({ corrected }) => corrected)).toContain("The whole name");
    // A file with a page for each person reads them one after another, and skips what another record replaced.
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
    await expect(world.db.teamsProof.count()).resolves.toBeGreaterThan(0);

    await world.as("victor", () =>
      runTeamsCapability({ capability: openAgain, company, sent: {} }),
    );

    await expect(world.db.teamsCompany.findFirstOrThrow()).resolves.toMatchObject({
      closedAt: null,
    });
  });

  it("leaves a contract for our team to end", async () => {
    // It comes with a contract.
    const world = await makeTeamsWorld();

    await expect(world.as("victor", () => closeCompany(world.address))).resolves.toStrictEqual({
      reason: "contract",
      status: "refused",
    });
  });

  it("deletes everything but its bills, once it closed, its last bill is out and an owner wrote its name", async () => {
    const world = await makePayingWorld();
    const { db, organizationId, people } = world;

    await db.teamsProof.create({
      data: {
        code: organizationId,
        doneOn: new Date(),
        keepUntil: new Date("2099-01-01"),
        personId: people.nina.id,
        personName: "Nina Park",
        source: "here",
        title: "Fire safety",
      },
    });

    await db.teamsHistory.create({
      data: { after: { has: true }, by: "person", personName: "Maya Torres", what: "changeLogo" },
    });

    await db.teamsHistory.create({
      data: { by: "person", personId: people.victor.id, what: "openCompany" },
    });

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
    const bills = await prisma.brandPeriod.count({ where: { organizationId } });

    expect(bills).toBe(1);

    await expect(remove(world, "Finch")).resolves.toStrictEqual({
      reason: "name",
      status: "refused",
    });

    await expect(
      world.as("maya", () => deleteCompany({ company: world.address, name: "Finch Home" })),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await expect(remove(world)).resolves.toStrictEqual({ data: {}, status: "ready" });

    await expect(countWhatNamesIt(organizationId)).resolves.toStrictEqual({ brand_periods: bills });

    // It never paid, so what it used still counts for whoever opened it.
    const { userId } = people.victor;

    await expect(listUnpaidOpened(prisma, [userId])).resolves.toStrictEqual(
      new Map([[userId, [organizationId]]]),
    );

    // Their logos were on public addresses, in a folder of the store that isn't private.
    expect(vi.mocked(list).mock.calls).toContainEqual([
      { limit: 1000, prefix: `teams/${organizationId}/` },
    ]);

    const [proofs, parts, runs, history] = await Promise.all([
      db.teamsProof.count(),
      db.teamsOwnPart.count(),
      db.practiceRun.count(),
      db.teamsHistory.count(),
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

  it("waits for the last bill before it deletes anything", async () => {
    const world = await makeTeamsWorld({ isPaid: false });
    await startPaying(world);

    await prisma.subscription.updateMany({
      data: { endedAt: new Date(), status: "canceled" },
      where: { referenceId: world.organizationId },
    });

    await world.db.teamsCompany.updateMany({ data: { closedAt: new Date() }, where: {} });

    await expect(remove(world)).resolves.toStrictEqual({ reason: "bill", status: "refused" });
    await expect(world.db.teamsPerson.count()).resolves.toBeGreaterThan(0);
  });
});
