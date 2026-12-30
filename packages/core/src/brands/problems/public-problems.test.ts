import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { getAcademy } from "../academy/get-academy";
import { getBrandChangeReview } from "../changes/get-brand-change-review";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { searchSite } from "../sites/site-content";
import { getBrandProblem } from "./get-brand-problem";

/** A company whose only problem, with its course written, came from someone outside its team. */
async function visitorProblem() {
  const { answer, organizationId, owner, problem } = await payingCompany();
  const [first] = answer.lessons;

  if (!first) {
    throw new Error("The answer has no lessons.");
  }

  const place = { language: "en", organizationId };

  /** Everything anyone can read without the dashboard. */
  const look = async () => {
    const [academy, byLesson] = await Promise.all([
      getAcademy(place),
      searchSite({ ...place, query: first.lesson.title }),
    ]);

    return {
      courses: academy.courses.map((course) => course.title),
      lesson: byLesson.lessons.some((found) => found.id === first.lesson.id),
    };
  };

  const show = () =>
    publishBrandChanges({
      input: {
        fixes: [{ changes: [{ id: answer.course.id, model: "AcademyCourse", show: true }] }],
      },
      organizationId,
    });

  return { answer, look, organizationId, owner, problem, show };
}

const HIDDEN = { courses: [], lesson: false };

describe("a problem a visitor brought", () => {
  it("stays the team's once its course is on the page, in the course's own words", async () => {
    const { answer, look, organizationId, owner, problem, show } = await visitorProblem();
    const { id } = answer.course;
    const words = { description: "Ask the day you finish.", title: "Get paid sooner" };

    await db
      .update(tables.courses)
      .set({ ...words, outlineStatus: "completed" })
      .where(eq(tables.courses.id, id));

    await expect(look()).resolves.toStrictEqual(HIDDEN);

    await signInAs(owner);
    const own = { organizationId, problemId: problem.id };

    await expect(getBrandProblem(own)).resolves.toMatchObject({
      problem: { lesson: { courseId: id, isOnPage: false }, summary: problem.summary },
    });

    const change = await show();
    const batchId = "batchId" in change ? change.batchId : "";

    expect(change).toMatchObject({ status: "published" });

    // Whoever approves reads all that goes public, not only its title.
    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        {
          items: [
            { change: "shown", kind: "presence" },
            { after: words.description, part: "line" },
          ],
          title: words.title,
        },
      ],
    });

    await expect(look()).resolves.toStrictEqual({ courses: [words.title], lesson: true });

    await expect(getBrandProblem(own)).resolves.toMatchObject({
      problem: { lesson: { isOnPage: true } },
    });

    await undoBrandChanges({ input: { batchId }, organizationId });

    await expect(look()).resolves.toStrictEqual(HIDDEN);
  });
});
