import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany, setAiPrice } from "../../_test-utils/company-learner";
import { searchSite } from "../sites/site-content";
import { requestCourse } from "./request-course";

/** The plan alone fills this limit. */
const FULL = 49;

function ticketProblem(organizationId: string) {
  return prisma.orm.public.BrandProblem.create({
    answerable: false,
    identityKey: randomUUID(),
    language: "en",
    organizationId,
    summary: "Export my invoices",
    ticketCount: 4,
    title: "Export my invoices",
  });
}

function owedAnswers(userId: string) {
  return prisma.orm.public.FollowUp.where({ kind: "writeBrandCourse", userId }).all();
}

describe("a course a company asks to have written", () => {
  beforeEach(() => setAiPrice());

  it("opens the same course however many times the problem is asked, and owes its writing", async () => {
    const { organizationId, owner } = await payingCompany();
    const problem = await ticketProblem(organizationId);
    await signInAs(owner);
    const ask = { problemId: problem.id };

    const first = await requestCourse({ ask, organizationId });
    const again = await requestCourse({ ask, organizationId });

    expect(first).toMatchObject({ status: "ready" });
    expect(again).toStrictEqual(first);

    await expect(owedAnswers(owner.id)).resolves.toMatchObject([
      { input: { courseId: "courseId" in first ? first.courseId : null } },
    ]);

    // Asked for by the team, so its page names it for everyone.
    await expect(
      searchSite({ language: "en", organizationId, query: "export my" }),
    ).resolves.toMatchObject({ problems: [{ id: problem.id }] });
  });

  it("writes what the team typed for customers, in a language the page has", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const ask = { language: "ja", words: "send a refund in one step" };

    const asked = await requestCourse({ ask, organizationId });

    await expect(
      prisma.orm.public.Course.where({ id: "courseId" in asked ? asked.courseId : "" }).first(),
    ).resolves.toMatchObject({
      language: "en",
      organizationId,
      title: "Send a refund in one step",
      visibility: "public",
    });
  });

  it("keeps a course for the team out of what customers ask, and writes it again once it failed", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const ask = { language: "en", teamOnly: true, words: "lend a bike" };

    const [asked, twice] = await Promise.all([
      requestCourse({ ask, organizationId }),
      requestCourse({ ask, organizationId }),
    ]);

    const courseId = "courseId" in asked ? asked.courseId : "";
    const owed = { kind: "writeBrandCourse", userId: owner.id } as const;

    expect(twice).toStrictEqual(asked);

    await expect(prisma.orm.public.Course.where({ id: courseId }).first()).resolves.toMatchObject({
      organizationId,
      title: "Lend a bike",
      visibility: "private",
    });

    await expect(
      countRows(prisma.orm.public.BrandProblem.where({ organizationId, title: "Lend a bike" })),
    ).resolves.toBe(0);

    await prisma.orm.public.FollowUp.where(owed).deleteAndCount();
    await requestCourse({ ask: { courseId }, organizationId });

    await expect(countRows(prisma.orm.public.FollowUp.where(owed))).resolves.toBe(0);

    await found(
      prisma.orm.public.Course.where({ id: courseId }).updateAll({ outlineStatus: "failed" }),
    );

    await requestCourse({ ask: { courseId }, organizationId });

    await expect(prisma.orm.public.FollowUp.where(owed).all()).resolves.toMatchObject([
      { input: { courseId } },
    ]);
  });

  it("starts nothing for another company's problem, or past the monthly limit", async () => {
    const [mine, theirs] = await Promise.all([payingCompany({ limit: FULL }), payingCompany()]);
    const problem = await ticketProblem(theirs.organizationId);
    await signInAs(theirs.owner);

    await expect(
      requestCourse({ ask: { problemId: randomUUID() }, organizationId: theirs.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(mine.owner);

    await expect(
      requestCourse({ ask: { problemId: problem.id }, organizationId: theirs.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      requestCourse({
        ask: { language: "en", words: "bake bread" },
        organizationId: mine.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "limitReached" });

    await expect(owedAnswers(mine.owner.id)).resolves.toStrictEqual([]);
  });
});
