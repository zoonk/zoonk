import { db, eq, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { searchSite } from "../sites/site-content";
import { PROMISED, academyCompany, academyCourseFixture } from "./_test-utils/academy-course";
import {
  answerInSteps,
  mockAcademyLessons,
  mockAnswer,
  mockNeed,
  mockVisitor,
} from "./_test-utils/company-requests";
import { getAnswerRoom } from "./answer-chapter";
import { ensureAnswerCourse } from "./answer-course";
import { findAnsweringCompany } from "./company-pages";
import { findGoalAnswer } from "./find-answer";
import { saveAcademyLessons } from "./save-academy-lessons";
import { startAcademyCourse } from "./start-academy-course";
import { startBrandPlan } from "./start-brand-plan";
import { startBrandRequest } from "./start-brand-request";
import { writeAnswer } from "./write-answer";
import { claimAnswer, planAnswerChapter } from "./write-answer-course";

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

  return db.query.goals.findFirst({ where: { id: result.goal.id } }).then(foundRow);
}

describe(startAcademyCourse, () => {
  it("starts a course written before it was on the page at its first lesson, with nothing to write", async () => {
    const company = await academyCompany();
    const { answer, organizationId, owner } = company;
    const { id } = answer.course;

    await db
      .update(tables.courses)
      .set({ outlineStatus: "completed" })
      .where(eq(tables.courses.id, id));

    await signInAs(owner);

    await publishBrandChanges({
      input: { fixes: [{ changes: [{ id, model: "AcademyCourse", show: true }] }] },
      organizationId,
    });

    await visit(company);
    const goal = await startedGoal({ ...company, course: answer.course });

    expect(goal.primaryCourseId).toBe(id);
    await expect(db.$count(tables.chapters, eq(tables.chapters.homeCourseId, id))).resolves.toBe(1);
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

    const chapters = await db.query.chapters.findMany({
      where: { homeCourseId: company.course.id },
    });

    expect(chapters).toHaveLength(1);
    expect(other.primaryCourseId).toBe(company.course.id);
    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(1);
  });

  it.each([
    [
      "hid",
      ({ course }: Company) =>
        db
          .update(tables.academyCourses)
          .set({ hiddenAt: new Date() })
          .where(eq(tables.academyCourses.courseId, course.id))
          .returning()
          .then(foundRow),
    ],
    [
      "archived",
      ({ course }: Company) =>
        db
          .update(tables.courses)
          .set({ archivedAt: new Date() })
          .where(eq(tables.courses.id, course.id))
          .returning()
          .then(foundRow),
    ],
    [
      "took the product of",
      ({ product }: Company) =>
        db
          .update(tables.products)
          .set({ archivedAt: new Date() })
          .where(eq(tables.products.id, product.id))
          .returning()
          .then(foundRow),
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

  it("never makes someone wait for the courses the company is saving meanwhile", async () => {
    const company = await academyCompany();
    await visit(company);
    await startedGoal(company);
    await visit(company);
    const saving = Promise.withResolvers<null>();
    const locked = Promise.withResolvers<null>();

    const save = db.transaction(async (transaction) => {
      await lockCourseHome({ homeId: company.organizationId, transaction });
      locked.resolve(null);
      await saving.promise;
    });

    await locked.promise;
    const result = await start(company).finally(() => saving.resolve(null));
    await save;

    expect(result.status).toBe("created");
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

  it("starts the course as it was read when the page isn't in the person's language", async () => {
    const company = await academyCompany({ site: { languages: ["pt", "en"] } });

    await academyCourseFixture({
      ...company,
      language: "pt",
      originalId: company.course.id,
      title: "Sua corrente para de pular",
    });

    await visit(company);
    const goal = await startedGoal({ ...company, language: "ja" });

    expect(goal).toMatchObject({ language: "en", primaryCourseId: company.course.id });
  });
});

function listLessons(chapterId: string) {
  return db.query.chapterLessons
    .findMany({ orderBy: { position: "asc" }, where: { chapterId }, with: { lesson: true } })
    .then((rows) => rows.map((row) => row.lesson));
}

function toTarget({ course }: Pick<Company, "course">) {
  return { id: course.id, kind: "academy" } as const;
}

describe("the lessons of a course on a company's page", () => {
  beforeEach(() => {
    mockNeed();
    mockAnswer(4);
    mockAcademyLessons();
  });

  it("are the ones the page lists, in its order, each the course's own", async () => {
    const company = await academyCompany();
    const other = await academyCourseFixture({ ...company, title: "Ride without a squeak" });
    await visit(company);
    const goal = await startedGoal(company);

    const first = await answerInSteps(toTarget(company));
    const second = await answerInSteps(toTarget({ course: other }));
    const lessons = await listLessons(first.chapterId);

    expect(lessons.map((lesson) => lesson.title)).toStrictEqual(PROMISED);
    expect(second.lessonIds).toHaveLength(PROMISED.length);
    expect(second.lessonIds.some((id) => first.lessonIds.includes(id))).toBe(false);

    await expect(findGoalAnswer(goal.id)).resolves.toMatchObject({
      course: { status: "completed" },
      target: toTarget(company),
    });

    const chapter = foundRow(await db.query.chapters.findFirst({ where: { id: first.chapterId } }));

    expect(getAnswerRoom({ chapter, lessonCount: PROMISED.length })).toBe(0);

    await expect(
      db.query.courses.findFirst({ where: { id: company.course.id } }),
    ).resolves.toMatchObject({ isPublished: false, outlineStatus: "completed", productId: null });
  });

  it("stay the newer run's when a slow one finishes late", async () => {
    const company = await academyCompany();
    const target = toTarget(company);
    const course = await ensureAnswerCourse(target);

    if (!course) {
      throw new Error("The course has nothing to write.");
    }

    await claimAnswer({ chapterId: course.chapterId, workflowRunId: "slow" });
    const input = { course, target, workflowRunId: "slow" };
    const written = await writeAnswer({ ...input, courseId: course.courseId });

    if (!written) {
      throw new Error("The lessons weren't named.");
    }

    const plan = await planAnswerChapter({ ...input, written });
    const newer = await answerInSteps(target);

    await expect(saveAcademyLessons({ ...input, plan })).rejects.toThrow("Another run");

    const lessons = await listLessons(course.chapterId);

    expect(lessons.map((lesson) => lesson.id)).toStrictEqual(newer.lessonIds);
  });

  it("read the course's own product, whatever problem leads to it", async () => {
    const company = await academyCompany();
    const { course, organizationId, problem, product } = company;

    const other = await productFixture({ organizationId });

    await db
      .update(tables.brandProblems)
      .set({ courseId: course.id })
      .where(eq(tables.brandProblems.id, problem.id));

    await db
      .insert(tables.brandProblemProducts)
      .values({ line: "Helps.", position: 1, problemId: problem.id, productId: other.id });

    await expect(findAnsweringCompany(course.id)).resolves.toMatchObject({
      productIds: [product.id],
      uses: ["product"],
    });
  });
});

/** Someone whose request is for a problem that a course on the page solves. */
async function solved() {
  const company = await academyCompany();
  const { brandSlug, course, problem } = company;

  await db
    .update(tables.brandProblems)
    .set({ courseId: course.id })
    .where(eq(tables.brandProblems.id, problem.id));

  await visit(company);

  const asked = await startBrandRequest({
    brandSlug,
    input: { language: "en", problemId: problem.id },
  });

  if (!("request" in asked)) {
    throw new Error(`The request didn't start: ${asked.status}`);
  }

  return { ...company, requestId: asked.request.id };
}

describe("a problem that a course on the page solves", () => {
  beforeEach(() => {
    mockNeed();
    mockAnswer(4);
    mockAcademyLessons();
  });

  it("starts that course, with its one writer", async () => {
    const { course, requestId } = await solved();
    const plan = await startBrandPlan({ requestId });

    if (!("goal" in plan)) {
      throw new Error(`The plan didn't start: ${plan.status}`);
    }

    await expect(findGoalAnswer(plan.goal.id)).resolves.toMatchObject({
      course: { courseId: course.id },
      target: { id: course.id, kind: "academy" },
    });
  });

  it("leaves the course's lessons in the site's search, whoever brought the problem", async () => {
    const { course, organizationId } = await solved();
    const { chapterId } = await answerInSteps({ id: course.id, kind: "academy" });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.homeChapterId, chapterId));

    const find = async () => {
      const { lessons } = await searchSite({ language: "en", organizationId, query: "worn chain" });
      return lessons.map((lesson) => lesson.title);
    };

    await expect(find()).resolves.toStrictEqual(["Hear a worn chain"]);

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, course.id));

    await expect(find()).resolves.toStrictEqual([]);
  });

  it("gets an answer of its own once the company hides the course", async () => {
    const { course, requestId } = await solved();

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, course.id));

    await expect(startBrandPlan({ requestId })).resolves.toMatchObject({ status: "created" });

    await expect(
      db.$count(tables.goals, eq(tables.goals.primaryCourseId, course.id)),
    ).resolves.toBe(0);
  });

  it("never opens, by the box, a course the company wrote whole and hid", async () => {
    const { course, requestId } = await solved();
    await answerInSteps({ id: course.id, kind: "academy" });

    await db
      .update(tables.courses)
      .set({ model: "company" })
      .where(eq(tables.courses.id, course.id));

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, course.id));

    await startBrandPlan({ requestId });

    await expect(
      db.$count(tables.goals, eq(tables.goals.primaryCourseId, course.id)),
    ).resolves.toBe(0);
  });

  it("starts nothing once the company archives the course", async () => {
    const { course, requestId } = await solved();

    await db
      .update(tables.courses)
      .set({ archivedAt: new Date() })
      .where(eq(tables.courses.id, course.id));

    await expect(startBrandPlan({ requestId })).resolves.toStrictEqual({ status: "nothingToPlan" });
  });
});
