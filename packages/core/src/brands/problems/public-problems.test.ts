import { db, eq, tables } from "@zoonk/db";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { getBrandChangeReview } from "../changes/get-brand-change-review";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { listCompanyCourses } from "../lessons/company-courses";
import { searchSite } from "../sites/site-content";
import { getBrandProblem } from "./get-brand-problem";

const TITLE = "Get paid sooner";
const HIDDEN = { courses: [], lessons: [] };

/** A company that made a lesson for what someone outside its team asked, and hasn't shown it yet. */
async function answered() {
  const { organizationId, owner, problem, product } = await payingCompany();

  const { course } = await pageCourseFixture({
    hiddenAt: new Date(),
    organizationId,
    productId: product.id,
    title: TITLE,
  });

  await db
    .update(tables.brandProblems)
    .set({ courseId: course.id })
    .where(eq(tables.brandProblems.id, problem.id));

  /** Everything anyone can read without the dashboard. */
  const look = async () => {
    const page = { language: "en", organizationId };

    const [courses, found] = await Promise.all([
      listCompanyCourses(page),
      searchSite({ ...page, query: TITLE }),
    ]);

    return {
      courses: courses.map(({ title }) => title),
      lessons: found.lessons.map(({ title }) => title),
    };
  };

  return { course, look, organizationId, owner, problem };
}

describe("a question a visitor asked", () => {
  it("stays the team's once its lesson is on the page, in the lesson's own words", async () => {
    const { course, look, organizationId, owner, problem } = await answered();
    const own = { organizationId, problemId: problem.id };

    await expect(look()).resolves.toStrictEqual(HIDDEN);

    await signInAs(owner);

    await expect(getBrandProblem(own)).resolves.toMatchObject({
      problem: { lesson: { courseId: course.id, isOnPage: false }, summary: problem.summary },
    });

    const change = await publishBrandChanges({
      input: { fixes: [{ changes: [{ id: course.id, model: "AcademyCourse", show: true }] }] },
      organizationId,
    });

    const batchId = "batchId" in change ? change.batchId : "";

    expect(change).toMatchObject({ status: "published" });

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        { items: expect.arrayContaining([{ change: "shown", kind: "presence" }]), title: TITLE },
      ],
    });

    await expect(look()).resolves.toStrictEqual({ courses: [TITLE], lessons: [TITLE] });

    await expect(getBrandProblem(own)).resolves.toMatchObject({
      problem: { lesson: { isOnPage: true } },
    });

    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(look()).resolves.toStrictEqual(HIDDEN);
  });
});
