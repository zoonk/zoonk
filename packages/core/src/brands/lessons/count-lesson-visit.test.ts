import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { type User, db, eq, foundRow, inArray, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { getBillPeriod, listCharges, payingCompany } from "../../_test-utils/company-learner";
import { mockGuestSession, mockSession, mockSiteAccount } from "../../_test-utils/mock-session";
import { agreeWith, pageLesson } from "../../_test-utils/page-lesson";
import { FINISHED_LESSON_MICROS, PERSON_DAY_FINISHES } from "../billing/_utils/bill-amounts";
import { NUMBERS_DAYS, countLessonNumbers } from "../numbers/_utils/lesson-numbers";
import { giveBrandPage, returnToTeam } from "../pages/give-page";
import { getBrandPerson } from "../people/get-brand-person";
import { listBrandPeople } from "../people/list-brand-people";
import { type LessonVisitInput } from "./contract";
import { countLessonVisit } from "./count-lesson-visit";

type Company = Awaited<ReturnType<typeof payingCompany>>;

type Claim = { company: Company; lessonId: string };

/** `$49` of plan and `$0.10` for each finish it leaves room for. */
const limitFor = (finishes: number) => 49 + finishes / 10;

async function companyWithLesson(input: { limit?: number } = {}) {
  const company = await payingCompany(input);
  return { ...company, ...(await pageLesson(company)) };
}

function visit(
  { organization }: Pick<Company, "organization">,
  lessonId: string,
  input: LessonVisitInput,
) {
  return countLessonVisit({ brandSlug: organization.slug, input, lessonId });
}

async function customer({ agreed, organizationId }: { agreed?: boolean; organizationId: string }) {
  const user = await userFixture();
  await agreeWith({ agreed, organizationId, userId: user.id });
  return user;
}

/** Opened, and finished once there was time to read it. */
async function play(company: Pick<Company, "organization">, lessonId: string) {
  await visit(company, lessonId, { opened: true });
  await waitToRead(lessonId);
  return visit(company, lessonId, { finished: true });
}

const waitToRead = (lessonId: string) =>
  db
    .update(tables.brandPeople)
    .set({ lessonOpenedAt: sql`${tables.brandPeople.lessonOpenedAt} - interval '1 minute'` })
    .where(eq(tables.brandPeople.openLessonId, lessonId));

const listFinishes = (user: Pick<User, "id">) =>
  db.query.brandFinishes.findMany({ where: { userId: user.id } });

const readDay = (lessonId: string) => db.query.brandLessonDays.findFirst({ where: { lessonId } });

describe(countLessonVisit, () => {
  it("counts what visitors do at once, each screen once a call, and the company reads how far they got", async () => {
    const company = await companyWithLesson();
    const { course, lesson, organizationId, steps } = company;
    const [first = "", last = "", ...unseen] = steps.map(({ id }) => id);

    const answers = await Promise.all([
      ...Array.from({ length: 6 }, (_, index) =>
        visit(company, lesson.id, {
          opened: true,
          reached: index % 2 === 0 ? [first, last, first] : [last, first],
        }),
      ),
      visit(company, lesson.id, { reached: [first] }),
      visit(company, lesson.id, { finished: true, reached: [randomUUID()] }),
      visit(company, lesson.id, { wentOn: true }),
    ]);

    expect(new Set(answers.map(({ status }) => status))).toStrictEqual(new Set(["counted"]));

    await expect(
      countLessonNumbers({ days: NUMBERS_DAYS, now: new Date(), organizationId }),
    ).resolves.toStrictEqual([
      {
        courseId: course.id,
        embedded: { finished: 0, opened: 0, wentOn: 0 },
        finished: 1,
        language: "en",
        lessonId: lesson.id,
        opened: 6,
        screens: [
          { reached: 7, stepId: first },
          { reached: 6, stepId: last },
          ...unseen.map((stepId) => ({ reached: 0, stepId })),
        ],
        title: lesson.title,
        wentOn: 1,
      },
    ]);
  });

  it("counts nothing of the company's own team, or on a page that isn't live", async () => {
    const [company, hidden, removed] = await Promise.all([
      companyWithLesson(),
      companyWithLesson(),
      companyWithLesson(),
    ]);

    await Promise.all([
      db
        .update(tables.brandSites)
        .set({ state: "draft" })
        .where(eq(tables.brandSites.organizationId, hidden.organizationId)),
      db
        .update(tables.brandSites)
        .set({ removedAt: new Date() })
        .where(eq(tables.brandSites.organizationId, removed.organizationId)),
      agreeWith({ organizationId: company.organizationId, userId: company.owner.id }),
    ]);

    const everything = { finished: true, opened: true, wentOn: true };
    mockSession(company.owner.id);

    await expect(visit(company, company.lesson.id, everything)).resolves.toStrictEqual({
      status: "counted",
    });

    mockSession(null);

    const refused = await Promise.all([
      visit(hidden, hidden.lesson.id, everything),
      visit(removed, removed.lesson.id, everything),
      visit(company, hidden.lesson.id, everything),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual(["notFound", "notFound", "notFound"]);

    const days = await Promise.all(
      [company, hidden, removed].map(({ lesson }) => readDay(lesson.id)),
    );

    expect(days).toStrictEqual([undefined, undefined, undefined]);
    await expect(listFinishes(company.owner)).resolves.toStrictEqual([]);
  });

  it("knows nobody inside another page: a teammate counts, and whoever shares their progress has no finish or charge", async () => {
    const company = await companyWithLesson();
    const { lesson, organizationId, owner } = company;
    const user = await customer({ organizationId });

    for (const id of [owner.id, user.id]) {
      mockSession(id);

      // oxlint-disable-next-line no-await-in-loop -- One person at a time.
      await visit(company, lesson.id, { embedded: true, opened: true });
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await visit(company, lesson.id, { embedded: true, finished: true, wentOn: true });
    }

    mockSiteAccount({ organizationId, userId: user.id });
    await visit(company, lesson.id, { embedded: true, opened: true });

    await expect(readDay(lesson.id)).resolves.toMatchObject({
      embeddedFinished: 2,
      embeddedOpened: 3,
      embeddedWentOn: 2,
      finished: 2,
      opened: 3,
      wentOn: 2,
    });

    await expect(listFinishes(user)).resolves.toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);

    await expect(
      db.query.brandPeople.findFirst({ where: { organizationId, userId: user.id } }),
    ).resolves.toMatchObject({ lessonOpenedAt: null, openLessonId: null });

    // The company's own page still names the same person.
    await play(company, lesson.id);

    await expect(listFinishes(user)).resolves.toMatchObject([{ billed: true }]);

    await expect(readDay(lesson.id)).resolves.toMatchObject({
      embeddedFinished: 2,
      embeddedOpened: 3,
      finished: 3,
      opened: 4,
    });
  });

  it("saves and bills a named person's first finish once, however often it's sent", async () => {
    const company = await companyWithLesson({ limit: limitFor(1) });
    const { lesson, organizationId, owner } = company;
    const user = await customer({ organizationId });
    mockSession(user.id);

    const finish = () => visit(company, lesson.id, { finished: true });
    await visit(company, lesson.id, { opened: true });
    await waitToRead(lesson.id);
    await Promise.all(Array.from({ length: 5 }, () => finish()));
    await finish();

    const charges = await listCharges(organizationId);

    expect(charges).toMatchObject([
      { amountMicros: BigInt(FINISHED_LESSON_MICROS), kind: "lesson", lessonId: lesson.id },
    ]);

    expect(inspect(charges)).not.toContain(user.id);

    const period = await getBillPeriod(organizationId);

    expect(period).toMatchObject({
      reservedMicros: 0n,
      settledMicros: BigInt(FINISHED_LESSON_MICROS),
    });

    await expect(
      db.query.brandBillNotices.findMany({ where: { periodId: period.id } }),
    ).resolves.toMatchObject([{ kind: "limitReached" }]);

    await signInAs(owner);

    await expect(getBrandPerson({ organizationId, personId: user.id })).resolves.toMatchObject({
      person: { finished: [{ lessonId: lesson.id, title: lesson.title }], lessons: 1 },
    });

    await expect(listBrandPeople({ organizationId })).resolves.toMatchObject({
      people: [{ id: user.id, lessons: 1 }],
    });

    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(listFinishes(user)).resolves.toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual(charges);
  });

  it.each([
    {
      change: "it has no plan",
      prepare: ({ organizationId }: Company) =>
        db
          .update(tables.subscriptions)
          .set({ endedAt: new Date(), status: "canceled" })
          .where(eq(tables.subscriptions.referenceId, organizationId)),
      raise: ({ organizationId }: Company) =>
        db
          .update(tables.subscriptions)
          .set({ endedAt: null, status: "active" })
          .where(eq(tables.subscriptions.referenceId, organizationId)),
    },
    {
      change: "its limit has room for less than all of it",
      prepare: ({ organizationId }: Company) =>
        db
          .update(tables.brandSites)
          .set({ monthlyLimitMicros: 49_099_999n })
          .where(eq(tables.brandSites.organizationId, organizationId)),
      raise: ({ organizationId }: Company) =>
        db
          .update(tables.brandSites)
          .set({ monthlyLimitMicros: null })
          .where(eq(tables.brandSites.organizationId, organizationId)),
    },
    {
      change: "work in progress holds what's left",
      prepare: async ({ organizationId, subscription }: Company) => {
        await db
          .update(tables.brandSites)
          .set({ monthlyLimitMicros: 49_150_000n })
          .where(eq(tables.brandSites.organizationId, organizationId));

        const period = foundRow(
          await db
            .insert(tables.brandPeriods)
            .values({
              endsAt: foundRow(subscription.periodEnd),
              organizationId,
              startsAt: foundRow(subscription.periodStart),
              subscriptionId: subscription.id,
            })
            .returning(),
        );

        await db
          .insert(tables.brandHolds)
          .values({
            heldMicros: 50_001,
            organizationId,
            periodId: period.id,
            workKey: `system:${randomUUID()}`,
          });
      },
      raise: ({ organizationId }: Company) =>
        db
          .update(tables.brandHolds)
          .set({ settledAt: new Date() })
          .where(eq(tables.brandHolds.organizationId, organizationId)),
    },
  ])(
    "saves a finish the company can't pay for, and never bills it later, when $change",
    async ({ prepare, raise }) => {
      const company = await companyWithLesson();
      const { lesson, organizationId } = company;
      const user = await customer({ organizationId });
      await prepare(company);
      mockSession(user.id);

      await play(company, lesson.id);
      await raise(company);
      await play(company, lesson.id);

      await expect(listFinishes(user)).resolves.toMatchObject([{ billed: false, organizationId }]);
      await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
    },
  );

  it.each([
    {
      claim: "one nobody saw them open",
      send: ({ company, lessonId }: Claim) => visit(company, lessonId, { finished: true }),
    },
    {
      claim: "one opened in the same request",
      send: ({ company, lessonId }: Claim) =>
        visit(company, lessonId, { finished: true, opened: true }),
    },
    {
      claim: "one opened a moment ago",
      send: async ({ company, lessonId }: Claim) => {
        await visit(company, lessonId, { opened: true });
        return visit(company, lessonId, { finished: true });
      },
    },
    {
      claim: "another than the one they opened",
      send: async ({ company, lessonId }: Claim) => {
        const { lesson } = await pageLesson({ organizationId: company.organizationId });
        await visit(company, lesson.id, { opened: true });
        await waitToRead(lesson.id);
        return visit(company, lessonId, { finished: true });
      },
    },
  ])("names and bills nobody for a lesson an app says is finished: $claim", async ({ send }) => {
    const company = await companyWithLesson();
    const { lesson, organizationId } = company;
    const user = await customer({ organizationId });
    mockSession(user.id);

    await send({ company, lessonId: lesson.id });

    await expect(listFinishes(user)).resolves.toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
    await expect(readDay(lesson.id)).resolves.toMatchObject({ finished: 1 });

    await play(company, lesson.id);

    await expect(listFinishes(user)).resolves.toMatchObject([{ billed: true }]);
  });

  it("bills a lesson an edit left one press to read, though its finish is told before its opening", async () => {
    const company = await companyWithLesson();
    const { lesson, organizationId, steps } = company;
    const user = await customer({ organizationId });
    const between = steps.slice(1, -1).map(({ id }) => id);

    await db
      .update(tables.steps)
      .set({ retiredAt: new Date() })
      .where(inArray(tables.steps.id, between));

    mockSession(user.id);

    await visit(company, lesson.id, { finished: true });
    await visit(company, lesson.id, { opened: true });

    await expect(listFinishes(user)).resolves.toMatchObject([{ billed: true }]);
  });

  it("saves and bills the finish of someone back at a lesson they left near its end", async () => {
    const company = await companyWithLesson();
    const { lesson, organizationId } = company;
    const user = await customer({ organizationId });
    mockSession(user.id);

    await visit(company, lesson.id, { opened: true });
    await waitToRead(lesson.id);
    await visit(company, lesson.id, { opened: true });
    await visit(company, lesson.id, { finished: true });

    await expect(listFinishes(user)).resolves.toHaveLength(1);
    await expect(listCharges(organizationId)).resolves.toHaveLength(1);
  });

  it("bills ten finishes a day for one person at most, and saves the eleventh", async () => {
    const company = await companyWithLesson();
    const { organizationId } = company;

    const [user, other, ...lessons] = await Promise.all([
      customer({ organizationId }),
      customer({ organizationId }),
      ...Array.from({ length: PERSON_DAY_FINISHES + 1 }, () => pageLesson({ organizationId })),
    ]);

    mockSession(user.id);

    for (const { lesson } of lessons) {
      // oxlint-disable-next-line no-await-in-loop -- One person plays one lesson at a time.
      await play(company, lesson.id);
    }

    const finishes = await listFinishes(user);

    expect(finishes).toHaveLength(PERSON_DAY_FINISHES + 1);
    expect(finishes.filter(({ billed }) => billed)).toHaveLength(PERSON_DAY_FINISHES);

    mockSession(other.id);
    await play(company, company.lesson.id);

    await expect(listCharges(organizationId)).resolves.toHaveLength(PERSON_DAY_FINISHES + 1);
  });

  it("names and bills nobody who didn't agree, a guest or someone on another company's site", async () => {
    const [company, elsewhere] = await Promise.all([companyWithLesson(), payingCompany()]);
    const { lesson, organizationId } = company;

    const [stranger, follower, guest, visitor] = await Promise.all([
      userFixture(),
      customer({ agreed: false, organizationId }),
      customer({ organizationId }),
      customer({ organizationId }),
    ]);

    mockSession(stranger.id);
    await play(company, lesson.id);
    mockSession(follower.id);
    await play(company, lesson.id);
    mockGuestSession(guest.id);
    await play(company, lesson.id);

    mockSession(null);

    mockSiteAccount({ organizationId: elsewhere.organizationId, userId: visitor.id });
    await play(company, lesson.id);

    await expect(
      db.query.brandFinishes.findMany({ where: { organizationId } }),
    ).resolves.toStrictEqual([]);

    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
    await expect(readDay(lesson.id)).resolves.toMatchObject({ finished: 4 });
  });

  it("leaves who finished what with the team they agreed with when the page changes hands", async () => {
    const company = await companyWithLesson();
    const { lesson, organizationId } = company;

    const [user, late, winner] = await Promise.all([
      customer({ organizationId }),
      customer({ organizationId }),
      userFixture(),
    ]);

    mockSession(user.id);
    await play(company, lesson.id);

    await db.transaction((tx) =>
      giveBrandPage(tx, {
        organizationId,
        people: [{ role: "owner", userId: winner.id }],
        proof: "dns",
      }),
    );

    const { hiddenId } = foundRow(
      await db.query.brandHandovers.findFirst({ where: { organizationId } }),
    );

    await expect(listFinishes(user)).resolves.toMatchObject([{ organizationId: hiddenId }]);

    mockSession(late.id);
    await play(company, lesson.id);

    await expect(listFinishes(late)).resolves.toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
    await expect(listCharges(hiddenId)).resolves.toHaveLength(1);

    await db.transaction((tx) => returnToTeam(tx, { hiddenId, organizationId }));

    await expect(listFinishes(user)).resolves.toMatchObject([{ billed: true, organizationId }]);
  });
});
