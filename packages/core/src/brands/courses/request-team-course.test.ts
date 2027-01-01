import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { requestTeamCourse } from "./request-team-course";

/** The plan alone fills this limit. */
const FULL = 49;

function owedCourses(userId: string) {
  return db.query.followUps.findMany({ where: { kind: "writeBrandCourse", userId } });
}

describe("a course a company has written for its team", () => {
  it("is one course however often it's asked, out of what customers ask, and written again once it failed", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const ask = { language: "ja", words: "lend a bike" };

    const [asked, twice] = await Promise.all([
      requestTeamCourse({ ask, organizationId }),
      requestTeamCourse({ ask, organizationId }),
    ]);

    const courseId = "courseId" in asked ? asked.courseId : "";
    const owed = { kind: "writeBrandCourse", userId: owner.id } satisfies Filter<"followUps">;

    expect(twice).toStrictEqual(asked);

    await expect(db.query.courses.findFirst({ where: { id: courseId } })).resolves.toMatchObject({
      language: "en",
      organizationId,
      title: "Lend a bike",
      visibility: "private",
    });

    await expect(
      db.$count(
        tables.brandProblems,
        matching.brandProblems({ organizationId, title: "Lend a bike" }),
      ),
    ).resolves.toBe(0);

    await db.delete(tables.followUps).where(matching.followUps(owed));
    await requestTeamCourse({ ask: { courseId }, organizationId });

    await expect(db.$count(tables.followUps, matching.followUps(owed))).resolves.toBe(0);

    await db
      .update(tables.courses)
      .set({ outlineStatus: "failed" })
      .where(eq(tables.courses.id, courseId));

    await requestTeamCourse({ ask: { courseId }, organizationId });

    await expect(db.query.followUps.findMany({ where: owed })).resolves.toMatchObject([
      { input: { courseId } },
    ]);
  });

  it("starts nothing for a course of another company's, or past the monthly limit", async () => {
    const [mine, theirs] = await Promise.all([payingCompany({ limit: FULL }), payingCompany()]);
    await signInAs(theirs.owner);

    await expect(
      requestTeamCourse({
        ask: { courseId: mine.answer.course.id },
        organizationId: theirs.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(mine.owner);

    await expect(
      requestTeamCourse({
        ask: { language: "en", words: "bake bread" },
        organizationId: mine.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "limitReached" });

    await expect(owedCourses(mine.owner.id)).resolves.toStrictEqual([]);
  });
});
