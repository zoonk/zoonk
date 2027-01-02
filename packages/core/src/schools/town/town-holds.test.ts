import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { dayAgo } from "../_test-utils/plan-end";
import { resetMail } from "../_test-utils/reset-mail";
import { asAccount } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import {
  PLACE,
  addList,
  addOne,
  answer,
  findSchool,
  makeOffice,
  openAlone,
  sentTo,
} from "../_test-utils/town-office";
import { withinSchool } from "../_test-utils/within-school";
import { askSchool } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { joinSchool } from "../invitations/join-school";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";
import { askToJoin } from "../schools/ask-to-join";
import { writeSchool } from "../seed/write-school";
import { leaveOwnTown } from "./change-town";
import { seeTown } from "./see-town";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

type Office = Awaited<ReturnType<typeof makeOffice>>;

/** A school of the town with a principal and a student in it. */
async function addSchoolWithPeople({
  office,
  staff = [],
}: {
  office: Office;
  staff?: { email: string; name: [string, string]; role: "counselor" }[];
}) {
  const [line = ""] = (await addList(1)).ids;
  const principal = await userFixture({ name: "Paula Nadar" });

  const schoolId = await writeSchool({
    ...PLACE,
    classes: [{ ...CLASS, students: [["Ava", "Moss"]], subjects: ["math"] }],
    confirmed: false,
    contract: null,
    key: randomUUID(),
    name: "Riverside",
    parentKey: office.key,
    staff: [{ email: principal.email, name: ["Paula", "Nadar"], role: "principal" }, ...staff],
  });

  await db
    .update(tables.schools)
    .set({ officialSchoolId: line })
    .where(eq(tables.schools.id, schoolId));

  return { act: <T>(run: () => Promise<T>) => asAccount(principal, run), principal, schoolId };
}

const removeAccount = (id: string) => db.delete(tables.users).where(eq(tables.users.id, id));

const listPlans = (referenceId: string) =>
  db.query.subscriptions.findMany({ orderBy: { id: "asc" }, where: { referenceId } });

/** As if its plan's last day had been this many days ago. */
const endPlansOf = (referenceId: string, daysAgo: number) =>
  db
    .update(tables.organizationContracts)
    .set({ endsOn: dayAgo(daysAgo), startsOn: dayAgo(daysAgo + 29) })
    .where(eq(tables.organizationContracts.organizationId, referenceId));

describe("what a town never holds of a school, nor a school of a town", () => {
  beforeEach(() => resetMail());

  it("names nobody to run a school somebody was ever in, and our team hears who asks to", async () => {
    const office = await makeOffice();
    const counselor = await userFixture({ name: "Carl Yoon" });

    const led = await addSchoolWithPeople({
      office,
      staff: [{ email: counselor.email, name: ["Carl", "Yoon"], role: "counselor" }],
    });

    await office.add((await addList(1)).ids);
    const [empty] = (await office.start()).waiting;
    const { invited } = await ready(office.invite(empty?.id ?? ""));
    const principal = await userFixture({ name: "Rosa Lira" });
    await asAccount(principal, () => joinSchool({ code: invited[0]?.paper?.code ?? "" }));

    await removeAccount(led.principal.id);
    await removeAccount(principal.id);

    const somebody = await userFixture({ name: "Rosa Lira" });

    for (const schoolId of [led.schoolId, empty?.id ?? ""]) {
      // oxlint-disable-next-line no-await-in-loop -- One school after another.
      await expect(ready(office.invite(schoolId))).resolves.toStrictEqual({
        invited: [],
        skipped: [schoolId],
      });

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await asAccount(somebody, () => askToJoin({ schoolId }));
    }

    expect(sentTo(SCHOOLS_TEAM)).toHaveLength(2);
    expect(sentTo(office.email)).toHaveLength(0);

    await expect(office.start()).resolves.toMatchObject({ waiting: [] });
  });

  it("gives a school days to pick a plan once, however often it leaves", async () => {
    const office = await makeOffice({ hasPlan: true });
    const { act, schoolId } = await addSchoolWithPeople({ office });
    const pair = { schoolId, townId: office.townId };
    await act(() => leaveOwnTown(pair));

    await expect(listPlans(schoolId)).resolves.toHaveLength(1);

    await endPlansOf(schoolId, 2);

    await db
      .update(tables.schools)
      .set({ parentId: office.townId })
      .where(eq(tables.schools.id, schoolId));

    await act(() => leaveOwnTown(pair));

    await expect(listPlans(schoolId)).resolves.toHaveLength(1);
  });

  it("spends what's left of the school's own trial in the days after its town", async () => {
    const [line = ""] = (await addList(1)).ids;
    const office = await makeOffice({ hasPlan: true });
    const { account, schoolId } = await openAlone(line);
    const [trial] = await listPlans(schoolId);
    await endPlansOf(schoolId, 2);

    await db
      .update(tables.schools)
      .set({ parentId: office.townId })
      .where(eq(tables.schools.id, schoolId));

    await asAccount(account, () => leaveOwnTown({ schoolId, townId: office.townId }));

    await expect(
      db.query.organizationContracts.findMany({
        columns: { spendsFromId: true },
        orderBy: { createdAt: "asc" },
        where: { organizationId: schoolId },
      }),
    ).resolves.toStrictEqual([{ spendsFromId: null }, { spendsFromId: trial?.id }]);
  });

  it("never gets back a plan of its own that the town's took the place of", async () => {
    const office = await makeOffice({ hasPlan: true });
    const { act, schoolId } = await addSchoolWithPeople({ office });

    const own = await contractFixture({
      organizationId: schoolId,
      price: 120_000n,
      product: "schools",
    });

    await db
      .update(tables.organizationContracts)
      .set({ replacesIds: [own.subscriptionId], startsOn: dayAgo(10) })
      .where(eq(tables.organizationContracts.organizationId, office.townId));

    await act(() => leaveOwnTown({ schoolId, townId: office.townId }));

    await expect(readSchoolFacts(schoolId)).resolves.toMatchObject({
      plan: { isTrial: true, signedById: schoolId, state: "active" },
    });
  });

  it("keeps the days it promised when the town's own plan is in its last ones", async () => {
    const office = await makeOffice({ hasPlan: true });
    const { act, schoolId } = await addSchoolWithPeople({ office });
    await endPlansOf(office.townId, 1);

    await expect(act(() => ready(askSchool(seeTown, { schoolId })))).resolves.toMatchObject({
      town: { afterwards: "days" },
    });

    await act(() => leaveOwnTown({ schoolId, townId: office.townId }));

    await expect(listPlans(schoolId)).resolves.toMatchObject([{ status: "trialing" }]);
  });

  it("isn't let go of by somebody who is in the office for a while", async () => {
    const office = await makeOffice();
    const { schoolId } = await addSchoolWithPeople({ office });

    await withinSchool(office.townId, (client) =>
      client.update(tables.schoolRoles).set({ endsAt: new Date("2099-01-01") }),
    );

    await expect(office.letGo(schoolId)).resolves.toStrictEqual({
      reason: "notYours",
      status: "refused",
    });

    await expect(findSchool(schoolId)).resolves.toMatchObject({ parentId: office.townId });
  });

  it("adds its real school whatever a stranger who opened it says, and invites who runs it", async () => {
    const { ids } = await addList(2);
    const [silent = "", refusing = ""] = ids;
    const office = await makeOffice();
    await openAlone(silent);
    const { account, schoolId } = await openAlone(refusing);

    await expect(office.add(ids)).resolves.toMatchObject({ data: { added: 0, asked: 2 } });

    await answer(account, { isYes: false, schoolId, townId: office.townId });

    const { waiting } = await office.start();

    expect(waiting).toHaveLength(2);

    for (const { id } of waiting) {
      // oxlint-disable-next-line no-await-in-loop -- One school after another.
      await expect(ready(office.invite(id))).resolves.toMatchObject({ skipped: [] });
    }
  });

  it("adds a school picked from the list and typed as well once, and a whole town typed by hand", async () => {
    const { ids } = await addList(1);
    const office = await makeOffice();
    const typed = Array.from({ length: 120 }, (_, index) => `Hill ${index}`);

    await expect(office.add(ids, ["school 1 ", ...typed])).resolves.toMatchObject({
      data: { added: 121 },
    });
  });

  it("emails a principal once when a batch is sent again, and says whose email never went", async () => {
    const { id, office } = await addOne();
    const { email } = await userFixture({ name: "Rosa Lira" });
    vi.mocked(sendEmail).mockResolvedValueOnce({ data: null, error: new Error("Down") });

    await expect(ready(office.invite(id, { email }))).resolves.toMatchObject({
      invited: [{ sent: "failed" }],
    });

    await expect(office.start()).resolves.toMatchObject({
      waiting: [{ invited: { email, until: null } }],
    });

    await ready(office.invite(id, { email }));
    await ready(office.invite(id, { email }));

    expect(sentTo(email)).toHaveLength(2);

    await expect(office.start()).resolves.toMatchObject({
      waiting: [{ invited: { email, until: expect.any(String) } }],
    });
  });
});
