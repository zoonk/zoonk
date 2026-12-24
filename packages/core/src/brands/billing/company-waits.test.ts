import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { productFixture, productReleaseFixture } from "@zoonk/testing/fixtures/products";
import { sourceChangeNoticeFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import {
  companyLearner,
  companyLesson,
  payingCompany,
  setAiPrice,
} from "../../_test-utils/company-learner";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { listCoursesBehind } from "../../library/products/course-release";
import { prepareFlaggedContent } from "../../library/review-flags/flagged-content";
import { MICROS_PER_DOLLAR } from "./_utils/bill-amounts";
import { getCompanyBill } from "./get-company-bill";
import { holdApprovedRewrite } from "./hold-approved-rewrite";
import { holdBoundedCompanyWork } from "./hold-company-work";
import { holdFixMedia } from "./hold-fix-media";
import { holdLessonUpkeep } from "./hold-lesson-upkeep";
import { setMonthlyLimit } from "./set-monthly-limit";
import { tidyBill } from "./tidy-bill";

vi.mock("../../follow-ups/follow-up-starter", { spy: true });

type Company = Awaited<ReturnType<typeof payingCompany>>;

/** The plan alone fills this limit. */
const FULL = 49;

function changeLimit({ organization, organizationId, owner }: Company, limitCents: number | null) {
  const actor = {
    clientId: "dashboard",
    organizationId,
    role: "owner",
    seesTeam: true,
    slug: organization.slug,
    userId: owner.id,
  } as const;

  return setMonthlyLimit.bind({ limitCents })?.run(actor);
}

async function flaggedLesson(organizationId: string | null) {
  const [lesson, source] = await Promise.all([companyLesson({ organizationId }), sourceFixture()]);
  const notice = await sourceChangeNoticeFixture({ sourceId: source.id });

  const flag = await prisma.orm.public.ContentReviewFlag.create({
    lessonId: lesson.id,
    noticeId: notice.id,
  });

  return { flagId: flag.id, lesson };
}

function changeWithPicture({ organizationId, owner }: Company) {
  const need = {
    category: "photo",
    key: randomUUID(),
    kind: "picture",
    language: "en",
    request: "A bike with its saddle at hip height",
  };

  return prisma.orm.public.ContentFix.create({
    batchId: randomUUID(),
    changes: [],
    effects: {},
    media: [{ need, result: null }],
    mediaOwedAt: new Date(),
    organizationId,
    proposerClientId: "dashboard",
    proposerId: owner.id,
    reason: "",
    unit: "lesson",
    unitId: randomUUID(),
  });
}

function approvedRewrite({ organizationId, owner }: Company, lessonId: string) {
  return prisma.orm.public.ContentFix.create({
    batchId: randomUUID(),
    changes: [{ id: lessonId, op: "rewrite" }],
    decidedAt: new Date(),
    deciderId: owner.id,
    effects: {},
    media: [],
    organizationId,
    proposerClientId: "dashboard",
    reason: "",
    status: "applied",
    unit: "lesson",
    unitId: lessonId,
  });
}

describe("a company's own work at a full limit", () => {
  beforeEach(() => {
    setAiPrice();
    vi.mocked(startFollowUps).mockResolvedValue();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("leaves an outdated lesson up until the limit is raised, and never holds up anyone else's", async () => {
    const company = await payingCompany({ limit: FULL });

    const [own, library] = await Promise.all([
      flaggedLesson(company.organizationId),
      flaggedLesson(null),
    ]);

    const flagIds = [own.flagId, library.flagId];
    const upkeep = { lessonId: own.lesson.id, runId: randomUUID() };

    await expect(prepareFlaggedContent({ flagIds })).resolves.toMatchObject({
      lessonIds: [library.lesson.id],
    });

    await expect(holdLessonUpkeep(upkeep)).resolves.toStrictEqual({ status: "waiting" });

    await changeLimit(company, 6000);

    const { lessonIds } = await prepareFlaggedContent({ flagIds });

    expect(lessonIds.toSorted()).toStrictEqual([own.lesson.id, library.lesson.id].toSorted());

    await expect(holdLessonUpkeep(upkeep)).resolves.toStrictEqual({
      holdId: expect.any(String),
      status: "ready",
    });
  });

  it("keeps an approved rewrite waiting, counts it for the owner, and holds it once there's room", async () => {
    const company = await payingCompany({ limit: FULL });
    const { organizationId, owner } = company;
    const lesson = await companyLesson({ organizationId });
    const fix = await approvedRewrite(company, lesson.id);
    const rewrite = { fixId: fix.id, lessonId: lesson.id };

    await expect(holdApprovedRewrite(rewrite)).resolves.toStrictEqual({ status: "waiting" });

    await signInAs(owner);

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitReached: true, waiting: { changes: 0, lessons: 1 } },
    });

    await changeLimit(company, 6000);

    const started = await holdApprovedRewrite(rewrite);

    expect(started).toStrictEqual({ holdId: expect.any(String), status: "ready" });
    await expect(holdApprovedRewrite(rewrite)).resolves.toStrictEqual(started);

    await changeLimit(company, FULL * 100);

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitReached: true, waiting: { changes: 0, lessons: 0 } },
    });
  });

  it("waits and says so when what's left might not cover a lesson that needs fixing", async () => {
    const company = await payingCompany({ limit: 49.7 });
    const { organizationId, owner } = company;
    const lesson = await companyLesson({ organizationId });
    const fix = await approvedRewrite(company, lesson.id);

    await expect(
      holdApprovedRewrite({ fixId: fix.id, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ status: "waiting" });

    await signInAs(owner);

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitReached: true, waiting: { lessons: 1 } },
    });
  });

  it("never writes an approved rewrite for free after the company cancels", async () => {
    const company = await payingCompany({ limit: FULL });
    const lesson = await companyLesson({ organizationId: company.organizationId });
    const fix = await approvedRewrite(company, lesson.id);

    await found(
      prisma.orm.public.Subscription.where({ id: company.subscription.id }).updateAll({
        endedAt: new Date(),
        status: "canceled",
      }),
    );

    await expect(
      holdApprovedRewrite({ fixId: fix.id, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ status: "waiting" });
  });

  it("starts a release's update once there's room", async () => {
    const company = await payingCompany({ limit: FULL });
    const { answer, organizationId } = company;
    const lessonIds = answer.lessons.map(({ lesson }) => lesson.id);

    const [product] = await Promise.all([
      productFixture({ organizationId }),
      companyLearner({ lessonIds, organizationId }).then(({ goal }) =>
        found(
          prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
            primaryCourseId: answer.course.id,
          }),
        ),
      ),
    ]);

    await productReleaseFixture({ productId: product.id, releasedAt: new Date("2026-01-10") });

    await found(
      prisma.orm.public.Course.where({ id: answer.course.id }).updateAll({ productId: product.id }),
    );

    const courses = { courseIds: [answer.course.id] };

    await expect(listCoursesBehind(courses)).resolves.toStrictEqual([]);

    await changeLimit(company, null);

    await expect(listCoursesBehind(courses)).resolves.toStrictEqual([answer.course.id]);
  });

  it("keeps an edit's pictures waiting, tells the owner, and starts them on a raised limit", async () => {
    const company = await payingCompany({ limit: FULL });
    const { organizationId, owner } = company;
    const [fix] = await Promise.all([changeWithPicture(company), flaggedLesson(organizationId)]);

    await expect(holdFixMedia(fix.id)).resolves.toStrictEqual({ status: "waiting" });

    await signInAs(owner);

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitReached: true, waiting: { changes: 1, lessons: 1 } },
    });

    await changeLimit(company, 6000);

    expect(startFollowUps).toHaveBeenCalledExactlyOnceWith(owner.id);

    await expect(holdFixMedia(fix.id)).resolves.toStrictEqual({
      holdId: expect.any(String),
      status: "ready",
    });

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitReached: false, waiting: { changes: 0, lessons: 0 } },
    });
  });

  it("takes any limit the company asks for", async () => {
    const company = await payingCompany();
    const { organizationId, owner } = company;
    await signInAs(owner);
    const limitCents = 10_000_000_001;

    await expect(changeLimit(company, limitCents)).resolves.toStrictEqual({ status: "done" });

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitCents, limitReached: false },
    });
  });

  it("refuses a limit the page alone passes, which would stop every new lesson", async () => {
    const company = await payingCompany();
    const { organizationId, owner } = company;
    await signInAs(owner);

    expect(changeLimit(company, FULL * 100 - 1)).toBeUndefined();
    await expect(changeLimit(company, FULL * 100)).resolves.toStrictEqual({ status: "done" });

    await expect(getCompanyBill({ organizationId })).resolves.toMatchObject({
      month: { limitCents: FULL * 100 },
    });
  });

  it("starts what waited when a new month opens", async () => {
    const company = await payingCompany({ limit: FULL + 1 });
    const { organizationId, owner, subscription } = company;

    await prisma.orm.public.BrandPeriod.create({
      endsAt: new Date(),
      organizationId,
      settledMicros: BigInt(MICROS_PER_DOLLAR),
      startsAt: subscription.periodStart ?? new Date(),
      subscriptionId: subscription.id,
    });

    const fix = await changeWithPicture(company);

    await expect(holdFixMedia(fix.id)).resolves.toStrictEqual({ status: "waiting" });

    await found(
      prisma.orm.public.Subscription.where({ id: subscription.id }).updateAll({
        periodStart: new Date(),
      }),
    );

    await tidyBill(organizationId);

    expect(startFollowUps).toHaveBeenCalledWith(owner.id);
    await expect(holdFixMedia(fix.id)).resolves.toMatchObject({ status: "ready" });
  });

  it("still makes a page's one writing per language", async () => {
    const { organizationId } = await payingCompany({ limit: FULL });

    await expect(
      holdBoundedCompanyWork({ costMicros: 1000, id: randomUUID(), organizationId }),
    ).resolves.toBeNull();
  });
});
