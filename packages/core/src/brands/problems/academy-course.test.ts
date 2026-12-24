import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { academyCompany, academyCourseFixture } from "./_test-utils/academy-course";
import { mockVisitor } from "./_test-utils/company-requests";
import { startAcademyCourse } from "./start-academy-course";

type Company = Awaited<ReturnType<typeof academyCompany>>;

/** Someone on the company's own site. */
async function visit({ organizationId }: Pick<Company, "organizationId">) {
  const user = await userFixture();
  mockVisitor({ organizationId, user });
  return user;
}

function start({
  brandSlug,
  course,
  language = "en",
}: Pick<Company, "brandSlug"> & { course: { id: string }; language?: string }) {
  return startAcademyCourse({ brandSlug, courseId: course.id, language });
}

async function startedGoal(company: Parameters<typeof start>[0]) {
  const result = await start(company);

  if (!("goal" in result)) {
    throw new Error(`The course didn't start: ${result.status}`);
  }

  return prisma.goal.findUniqueOrThrow({ where: { id: result.goal.id } });
}

describe(startAcademyCourse, () => {
  it("starts a course written before it was on the page at its first lesson, with nothing to write", async () => {
    const company = await academyCompany();
    const { answer, organizationId, owner } = company;
    const { id } = answer.course;
    await prisma.course.update({ data: { outlineStatus: "completed" }, where: { id } });
    await signInAs(owner);

    await publishBrandChanges({
      input: { fixes: [{ changes: [{ id, model: "AcademyCourse", show: true }] }] },
      organizationId,
    });

    await visit(company);
    const goal = await startedGoal({ ...company, course: answer.course });

    expect(goal.primaryCourseId).toBe(id);
    await expect(prisma.chapter.count({ where: { homeCourseId: id } })).resolves.toBe(1);
  });

  it("gives two people who start at once one course with one chapter", async () => {
    const company = await academyCompany();
    const user = await visit(company);

    const results = await Promise.all([start(company), start(company)]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "created",
      "existing",
    ]);

    await visit(company);
    const other = await startedGoal(company);
    const chapters = await prisma.chapter.findMany({ where: { homeCourseId: company.course.id } });

    expect(chapters).toHaveLength(1);
    expect(other.primaryCourseId).toBe(company.course.id);
    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it.each([
    [
      "hid",
      ({ course }: Company) =>
        prisma.academyCourse.update({
          data: { hiddenAt: new Date() },
          where: { courseId: course.id },
        }),
    ],
    [
      "archived",
      ({ course }: Company) =>
        prisma.course.update({ data: { archivedAt: new Date() }, where: { id: course.id } }),
    ],
    [
      "took the product of",
      ({ product }: Company) =>
        prisma.product.update({ data: { archivedAt: new Date() }, where: { id: product.id } }),
    ],
  ])("opens a course the company %s only for whoever has it", async (_, leave) => {
    const company = await academyCompany();
    await visit(company);
    const goal = await startedGoal(company);
    await leave(company);

    await expect(start(company)).resolves.toMatchObject({
      goal: { id: goal.id },
      status: "existing",
    });

    await visit(company);

    await expect(start(company)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts no course of a page the person can't see, or of another company", async () => {
    const [unclaimed, other] = await Promise.all([
      academyCompany({ site: { claimedAt: null } }),
      academyCompany(),
    ]);

    mockVisitor({ user: await userFixture() });

    await expect(start(unclaimed)).resolves.toStrictEqual({ status: "notFound" });

    await visit(unclaimed);

    await expect(start(unclaimed)).resolves.toMatchObject({ status: "created" });

    await visit(other);

    await expect(start({ ...other, course: unclaimed.course })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("starts the course in the person's language when the page has it there", async () => {
    const company = await academyCompany({ site: { languages: ["en", "pt"] } });

    const translated = await academyCourseFixture({
      ...company,
      language: "pt",
      originalId: company.course.id,
      title: "Sua corrente para de pular",
    });

    await visit(company);
    const goal = await startedGoal({ ...company, language: "pt" });

    expect(goal).toMatchObject({ language: "pt", primaryCourseId: translated.id });
  });
});
