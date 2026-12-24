import { answerBrandProblem } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { understandBrandNeed } from "@zoonk/ai/tasks/brands/understand-brand-need";
import { writeFirstStopPractice } from "@zoonk/ai/tasks/brands/write-first-stop-practice";
import { generateQuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { and, countRows, found, jsonAt, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../../auth/src/guests/link-guest-account";
import { prepareCourseGoalPlan } from "../../goals/prepare-course-goal-plan";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { buildLibraryQuestionContextSnapshot } from "../../lesson-questions/_utils/library-context-snapshot";
import {
  getLessonQuestionAccess,
  loadQuestionLessonContext,
} from "../../lesson-questions/_utils/question-access";
import { loadLessonSpecInputs } from "../../library/curriculum/lesson-spec-inputs";
import { planLessonSplits } from "../../library/curriculum/save-lesson-specs";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { listGoalPreparation } from "../../lookahead/goal-preparation";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { getSitePage } from "../sites/get-site";
import { getSiteProduct, searchSite } from "../sites/site-content";
import {
  PROVENANCE,
  answerInSteps,
  mockAnswer,
  mockNeed,
  mockVisitor,
  readRequestInSteps,
  toRun,
} from "./_test-utils/company-requests";
import { ensureAnswerCourse } from "./answer-course";
import { placeFirstStop, saveFirstStop, writeFirstStop } from "./first-stop";
import { findReadyPractice, savePractice, writePractice } from "./first-stop-practice";
import { findFirstStop } from "./first-stop-target";
import { getBrandRequest } from "./get-brand-request";
import { toProblemRequest } from "./problem-request";
import { startBrandPlan } from "./start-brand-plan";
import { startBrandRequest } from "./start-brand-request";
import {
  linkHelpingProducts,
  readLatestProblem,
  readRequest,
  saveProblem,
} from "./understand-request";

const SALES = "Hour,Visitors\n8 am,900\n9 am,48213\n10 am,8200\n";

/** What only this person wrote, which no shared call may carry. */
const PRIVATE = ["Quillfeather", "48213", "48,213", "zebra-invoices", "my sister's stall"];

async function company() {
  const brand = await brandSiteFixture();
  const slug = brand.organization.slug;

  await prisma.orm.public.BrandProblem.where({
    organizationId: brand.organization.id,
  }).deleteAndCount();

  return { ...brand, organizationId: brand.organization.id, slug };
}

async function ask({
  organizationId,
  slug,
  sourceIds,
  user,
  words = "Nobody pays at my sister's stall, says Quillfeather",
}: {
  organizationId: string;
  slug: string;
  sourceIds?: string[];
  user: { id: string };
  words?: string;
}) {
  mockVisitor({ organizationId, user });

  const started = await startBrandRequest({
    brandSlug: slug,
    input: { language: "en", sourceIds, words },
  });

  if (!("request" in started)) {
    throw new Error(`The request didn't start: ${started.status}`);
  }

  return started.request.id;
}

/** A file they attached on the company's own page. */
async function tableOf({ organizationId, userId }: { organizationId: string; userId: string }) {
  const source = await sourceFixture({
    extractedText: SALES,
    kind: "upload",
    mimeType: "text/csv",
    ownerId: userId,
    title: "zebra-invoices",
    visibility: "private",
  });

  await learnerSourceFixture({ organizationIds: [organizationId], sourceId: source.id, userId });

  return source.id;
}

async function planned({ lessons = 4 }: { lessons?: number } = {}) {
  const [brand, user] = await Promise.all([company(), userFixture({ name: "Quillfeather Ames" })]);
  mockNeed();
  mockAnswer(lessons);

  const sourceId = await tableOf({ organizationId: brand.organizationId, userId: user.id });
  const requestId = await ask({ ...brand, sourceIds: [sourceId], user });
  const problemId = await readRequestInSteps(requestId);

  if (!problemId) {
    throw new Error("The problem wasn't saved.");
  }

  const answer = await answerInSteps({ id: problemId, kind: "problem" });
  const plan = await startBrandPlan({ requestId });

  if (!("goal" in plan)) {
    throw new Error(`The plan didn't start: ${plan.status}`);
  }

  await prepareCourseGoalPlan({ goalId: plan.goal.id });
  return { answer, brand, goalId: plan.goal.id, problemId, requestId, sourceId, user };
}

function listPlanLessons(goalId: string) {
  return prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    ),
  )
    .orderBy((row) => row.position.asc())
    .select("lessonId", "status")
    .all()
    .then((items) => items.map((item) => item.lessonId));
}

const EXPLANATION = {
  check: {
    options: [
      { feedback: "Yes.", isCorrect: true, text: "The 9 am crowd" },
      { feedback: "No.", isCorrect: false, text: "The logo" },
    ],
    question: "What changed at 9 am?",
  },
  description: "Why nobody pays at 9 am.",
  goFurther: { overviewCourse: "", relatedQuestions: [] },
  recap: ["One", "Two", "Three"],
  screens: [
    { image: null, text: "At 9 am 48,213 people came.", title: "Your crowd" },
    { image: null, text: "They all waited.", title: "The wait" },
  ],
  title: "Your busiest hour",
};

function mockFirstStop() {
  vi.mocked(generateQuickExplanation).mockResolvedValue({
    ...toRun(EXPLANATION),
    chart: {
      categoryLabel: "Hour",
      chart: "bar",
      points: [
        { label: "8 am", value: "900" },
        { label: "9 am", value: "48213" },
        { label: "10 am", value: "8200" },
      ],
      screen: 1,
      title: "Visitors by hour",
      unit: null,
      valueLabel: "Visitors",
    },
  } as unknown as Awaited<ReturnType<typeof generateQuickExplanation>>);

  vi.mocked(writeFirstStopPractice).mockResolvedValue(
    toRun({ questions: [EXPLANATION.check], title: "Spot the crowd" }) as unknown as Awaited<
      ReturnType<typeof writeFirstStopPractice>
    >,
  );
}

async function writeFirstStopInSteps(goalId: string) {
  const target = await findFirstStop({ goalId });

  if (!target) {
    throw new Error("The plan needs no first stop.");
  }

  const written = await writeFirstStop({ target, workflowRunId: "stop" });
  const { lessonId } = await saveFirstStop({ target, workflowRunId: "stop", written });
  await placeFirstStop({ lessonId, target });
  return { lessonId, target, written };
}

/** A lesson's first screen as whoever is signed in gets it. */
async function readFirstScreen(lessonId: string) {
  const opened = await getPlayableLibraryLesson({ lessonId });
  return opened?.status === "ready" ? opened.lesson.steps[0] : null;
}

/** What the lesson's own run would write. */
async function writeLesson(lessonId: string) {
  await prisma.orm.public.Step.create({
    ...PROVENANCE,
    content: playableStepContent.check,
    kind: "check",
    lessonId,
    position: 0,
  });

  await found(
    prisma.orm.public.Lesson.where({ id: lessonId }).updateAll({
      contentStatus: "completed",
      specStatus: "completed",
    }),
  );
}

async function study({ goalId, lessonId }: { goalId: string; lessonId: string }) {
  const timeZone = "UTC";
  const started = await startLibraryLesson({ input: { goalId, timeZone }, lessonId });

  if (started.status !== "started") {
    throw new Error(`The lesson didn't open: ${started.status}`);
  }

  const { runId } = started.run;
  const steps = await prisma.orm.public.Step.where({ kind: "check", lessonId }).all();

  await Promise.all(
    steps.map((step) => {
      const { options } = parseStepContent("check", step.content);
      const optionId = options.find((option) => option.isCorrect)?.id ?? "";

      return checkLessonStep({
        input: { answer: { kind: "check", optionId }, durationMs: 5000, runId, timeZone },
        stepId: step.id,
      });
    }),
  );

  const finished = await completeLibraryLesson({ input: { runId, timeZone }, lessonId });

  if (finished.status !== "completed") {
    throw new Error(`The lesson didn't finish: ${finished.status}`);
  }
}

describe("a problem brought to a company", () => {
  it("is saved once when two people bring it in different words at the same moment", async () => {
    const [brand, first, second] = await Promise.all([company(), userFixture(), userFixture()]);

    mockNeed({ title: "Get paid on time" });
    const oneId = await ask({ ...brand, user: first, words: "Nobody pays me" });
    const one = await readRequest(oneId);
    mockNeed({ title: "Stop customers paying late" });
    const twoId = await ask({ ...brand, user: second, words: "They pay so late" });
    const two = await readRequest(twoId);

    const readings = [one, two].flatMap((reading) => {
      const request = reading && toProblemRequest({ draft: { language: "en" }, reading });
      return reading && request ? [{ reading, request }] : [];
    });

    const latestId = await readLatestProblem({
      language: "en",
      organizationId: brand.organizationId,
    });

    const saved = await Promise.all(
      readings.map((reading) => saveProblem({ ...reading, latestId })),
    );

    expect(saved.map((result) => result.status).toSorted()).toStrictEqual(["saved", "searchAgain"]);
  });

  it("is the one already there when the reading recognizes it, even said with private details", async () => {
    const [brand, first, second] = await Promise.all([company(), userFixture(), userFixture()]);
    const { organizationId } = brand;

    await prisma.orm.public.BrandProblem.create({
      answerable: true,
      identityKey: "run a calmer business",
      language: "en",
      organizationId,
      starterPosition: 0,
      summary: "Run a calmer business",
      title: "Run a calmer business",
    });

    mockNeed();
    const problemId = await readRequestInSteps(await ask({ ...brand, user: first }));

    const line = "Reminds all 48,213 of them";
    const products = [{ key: "P1", line }];
    mockNeed({ isPersonal: true, products, sameAs: "N1", title: "Get my 48,213 invoices paid" });
    const requestId = await ask({ ...brand, user: second, words: "48,213 invoices, none paid" });

    await expect(readRequestInSteps(requestId)).resolves.toBe(problemId);

    const { problems } = vi.mocked(understandBrandNeed).mock.lastCall?.[0] ?? {};

    expect(problems).toStrictEqual([{ key: "N1", title: "Get paid on time" }]);

    // The same words can't lend their private line to a problem nobody has read yet.
    await prisma.orm.public.BrandProblemProduct.where({
      problemId: problemId ?? "",
    }).deleteAndCount();

    await expect(
      readRequestInSteps(
        await ask({ ...brand, user: second, words: "48,213 invoices, still none paid" }),
      ),
    ).resolves.toBeNull();

    await expect(
      prisma.orm.public.BrandProblem.where({ organizationId, starterPosition: null })
        .include("products")
        .all(),
    ).resolves.toMatchObject([{ id: problemId, products: [] }]);

    mockNeed({ outcome: "unsafe", sameAs: "N1" });
    const refusedId = await ask({ ...brand, user: second, words: "do harm" });

    await expect(readRequestInSteps(refusedId)).resolves.toBeNull();

    await expect(getBrandRequest({ requestId: refusedId })).resolves.toMatchObject({
      request: { status: "unsafe" },
    });
  });

  it("is read with a bounded part of a large catalog, and names the product that helps", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    const { organizationId } = brand;

    const added = await prisma.orm.public.Product.createAll(
      Array.from({ length: 200 }, (_, index) => ({
        createdAt: new Date(Date.now() + index),
        description: index === 199 ? "Turns receipts into a tax report." : "Prints a label.",
        model: "test",
        name: `Item ${index}`,
        normalizedName: `item ${index}`,
        organizationId,
        promptVersion: "test",
        runId: "test",
        slug: `item-${index}`,
        website: "https://example.com",
      })),
    );

    const read = vi.mocked(understandBrandNeed);
    mockNeed({ products: [{ key: "P40", line: "Makes the report for you" }] });
    const words = "my receipts are a mess at tax time";
    const reading = await readRequest(await ask({ ...brand, user, words }));
    const { products } = read.mock.lastCall?.[0] ?? { products: [] };

    expect(products).toHaveLength(201);
    expect(products.filter((product) => product.line !== null)).toHaveLength(40);
    expect(products[39]).toMatchObject({ key: "P40", name: "Item 199" });

    expect(reading?.products).toStrictEqual([
      { line: "Makes the report for you", productId: added.at(-1)?.id },
    ]);

    // One picked by its name alone shows what the company says of it.
    mockNeed({ products: [{ key: "P201", line: "" }] });
    const other = await readRequest(await ask({ ...brand, user, words }));

    expect(other?.products).toMatchObject([{ line: "Prints a label." }]);
  });

  it("gets one course however many people start its plan at once", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    mockNeed();
    const problemId = await readRequestInSteps(await ask({ ...brand, user }));
    const target = { id: problemId ?? "", kind: "problem" } as const;

    const courses = await Promise.all([ensureAnswerCourse(target), ensureAnswerCourse(target)]);

    expect(courses[0]).toMatchObject({ status: "pending" });

    expect(new Set(courses.map((course) => course?.courseId)).size).toBe(1);
  });

  it("shares nothing the person wrote, sent or is called, and tells no other company", async () => {
    const { answer, brand, goalId, requestId, user } = await planned();

    await loadLessonDocuments({
      chapterId: answer.chapterId,
      courseId: answer.courseId,
      lessonId: answer.lessonIds[0] ?? "",
      query: "reminders",
    });

    const shared = [
      vi.mocked(answerBrandProblem).mock.calls,
      vi.mocked(decideLibraryIdentity).mock.calls,
      vi.mocked(generateSearchTerms).mock.calls,
      await prisma.orm.public.Course.where({ id: answer.courseId }).first(),
      await prisma.orm.public.Chapter.where({ id: answer.chapterId }).first(),
      await prisma.orm.public.BrandProblem.where({ organizationId: brand.organizationId }).all(),
    ];

    const text = JSON.stringify(shared).toLowerCase();

    expect(vi.mocked(answerBrandProblem)).toHaveBeenCalledOnce();

    expect(PRIVATE.filter((word) => text.includes(word.toLowerCase()))).toStrictEqual([]);

    // The person's words reached only the call that's about them.

    expect(JSON.stringify(vi.mocked(understandBrandNeed).mock.calls)).toContain("Quillfeather");

    const other = await company();
    mockVisitor({ organizationId: other.organizationId, user });

    await expect(getBrandRequest({ requestId })).resolves.toStrictEqual({ status: "notFound" });

    await expect(startBrandPlan({ requestId })).resolves.toStrictEqual({ status: "notFound" });

    // Starting at a company never moves the person's own goal.
    const profile = await prisma.orm.public.UserLearningProfile.where({ userId: user.id }).first();

    expect(profile?.activeGoalId ?? null).toBeNull();

    await expect(
      prisma.orm.public.BrandPerson.where({ userId: user.id }).first(),
    ).resolves.toMatchObject({ consentedAt: null, currentGoalId: goalId });
  });

  it("started at zoonk.com, waits for the company's notice and becomes the person's current goal", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    const { organizationId } = brand;

    await prisma.orm.public.Subscription.create({
      plan: "brand",
      provider: "stripe",
      referenceId: organizationId,
      status: "active",
    });

    mockNeed();
    const requestId = await ask({ ...brand, user });
    await readRequestInSteps(requestId);
    mockVisitor({ user });

    await expect(startBrandPlan({ requestId })).resolves.toStrictEqual({
      brandSlug: brand.slug,
      status: "consentNeeded",
    });

    await expect(countRows(prisma.orm.public.Goal.where({ userId: user.id }))).resolves.toBe(0);

    await prisma.orm.public.BrandPerson.create({
      consentedAt: new Date(),
      organizationId,
      userId: user.id,
    });

    const plan = await startBrandPlan({ requestId });
    const profile = await prisma.orm.public.UserLearningProfile.where({ userId: user.id }).first();

    expect(plan).toMatchObject({ goal: { id: profile?.activeGoalId }, status: "created" });
  });

  it("asks a guest for nothing, since they have no name or email to share", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    const guest = { id: user.id, isAnonymous: true };

    await prisma.orm.public.Subscription.create({
      plan: "brand",
      provider: "stripe",
      referenceId: brand.organizationId,
      status: "active",
    });

    mockNeed();
    const requestId = await ask({ ...brand, user: guest });
    await readRequestInSteps(requestId);
    mockVisitor({ user: guest });

    await expect(startBrandPlan({ requestId })).resolves.toMatchObject({ status: "created" });
  });

  it("stays the person's alone when its words still carry their numbers", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    mockNeed({ title: "Handle 48,213 visitors" });
    mockAnswer(4);

    const requestId = await ask({
      ...brand,
      sourceIds: [await tableOf({ organizationId: brand.organizationId, userId: user.id })],
      user,
    });

    await expect(readRequestInSteps(requestId)).resolves.toBeNull();

    const answer = await answerInSteps({ id: requestId, kind: "request" });

    const [problems, course] = await Promise.all([
      countRows(prisma.orm.public.BrandProblem.where({ organizationId: brand.organizationId })),
      prisma.orm.public.Course.where({ id: answer.courseId }).first(),
    ]);

    expect(problems).toBe(0);

    expect(course).toMatchObject({ organizationId: null, userId: user.id, visibility: "private" });
  });

  it("counts when nothing the company offers helps, and has no plan", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    mockNeed({ outcome: "beyond", products: [] });
    const requestId = await ask({ ...brand, user });
    const problemId = await readRequestInSteps(requestId);

    await expect(
      prisma.orm.public.BrandProblem.where({ id: problemId ?? "" }).first(),
    ).resolves.toMatchObject({ answerable: false, courseId: null });

    await expect(startBrandPlan({ requestId })).resolves.toStrictEqual({ status: "nothingToPlan" });
  });

  it("is read once when the page suggested it, then known to everyone who picks it", async () => {
    const [brand, first, second] = await Promise.all([company(), userFixture(), userFixture()]);
    const key = { language: "en", organizationId: brand.organizationId };
    const title = "Get paid on time";

    const suggested = await prisma.orm.public.BrandProblem.create({
      ...key,
      answerable: true,
      identityKey: title.toLowerCase(),
      summary: title,
      title,
    });

    const pick = (user: { id: string }) => {
      mockVisitor({ organizationId: brand.organizationId, user });
      const input = { language: "en", problemId: suggested.id };
      return startBrandRequest({ brandSlug: brand.slug, input });
    };

    mockNeed();
    const picked = await pick(first);

    if (!("request" in picked)) {
      throw new Error(`The suggestion wasn't picked: ${picked.status}`);
    }

    const reading = await readRequest(picked.request.id);

    if (!reading) {
      throw new Error("The request is missing.");
    }

    expect(picked.status).toBe("reading");

    await linkHelpingProducts({ problemId: suggested.id, reading });

    await expect(pick(second)).resolves.toMatchObject({
      request: { products: [{ id: brand.product.id, imageUrl: null }], status: "helps" },
      status: "read",
    });
  });

  it("keeps its files for whoever corrects it, and stops once the page is taken down", async () => {
    const [brand, user] = await Promise.all([company(), userFixture()]);
    const sourceId = await tableOf({ organizationId: brand.organizationId, userId: user.id });
    mockNeed();
    const requestId = await ask({ ...brand, sourceIds: [sourceId], user });
    const problemId = await readRequestInSteps(requestId);

    await expect(getBrandRequest({ requestId })).resolves.toMatchObject({
      request: { files: [{ id: sourceId, kind: "table" }] },
    });

    await found(
      prisma.orm.public.BrandSite.where({ organizationId: brand.organizationId }).updateAll({
        removedAt: new Date(),
      }),
    );

    await expect(startBrandPlan({ requestId })).resolves.toStrictEqual({ status: "notFound" });
    await expect(readRequest(requestId)).resolves.toBeNull();

    await expect(ensureAnswerCourse({ id: problemId ?? "", kind: "problem" })).resolves.toBeNull();
  });

  it("reaches a page nobody claimed only from that page itself, and never one taken down", async () => {
    const [hidden, other, removed, user] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null } }),
      brandSiteFixture({ site: { claimedAt: null } }),
      brandSiteFixture({ site: { removedAt: new Date() } }),
      userFixture(),
    ]);

    mockNeed();

    const send = async ({ from, to }: { from: typeof hidden | null; to: typeof hidden }) => {
      mockVisitor({ organizationId: from?.organization.id, user });

      const { status } = await startBrandRequest({
        brandSlug: to.organization.slug,
        input: { language: "en", words: "Nobody pays me" },
      });

      return status;
    };

    await expect(send({ from: hidden, to: hidden })).resolves.toBe("reading");
    await expect(send({ from: null, to: hidden })).resolves.toBe("notFound");
    await expect(send({ from: other, to: hidden })).resolves.toBe("notFound");
    await expect(send({ from: removed, to: removed })).resolves.toBe("notFound");
  });
});

describe("the plan it leads to", () => {
  beforeEach(() => {
    mockFirstStop();
  });

  it("is the answer's chapter and nothing the course gains after it", async () => {
    const { answer, goalId } = await planned();

    await expect(listPlanLessons(goalId)).resolves.toStrictEqual(answer.lessonIds);

    const skill = await prisma.orm.public.LessonSkill.where({
      lessonId: answer.lessonIds[0] ?? "",
    }).firstOrThrow();

    const { organizationId } = await prisma.orm.public.Course.where({
      id: answer.courseId,
    }).firstOrThrow();

    const [later, extra] = await Promise.all([
      libraryChapterFixture({ homeCourseId: answer.courseId, organizationId }),
      libraryLessonFixture({ organizationId }),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: later.id, courseId: answer.courseId, position: 1 }),
      chapterLessonFixture({ chapterId: later.id, lessonId: extra.id }),
      lessonSkillFixture({ lessonId: extra.id, skillId: skill.skillId }),
    ]);

    await found(prisma.orm.public.Plan.where({ goalId }).updateAll({ inputsKey: "stale" }));
    await refreshGoalPath({ goalId });

    await expect(listPlanLessons(goalId)).resolves.toStrictEqual(answer.lessonIds);
  });

  it("never grows past ten lessons, whatever a lesson's own plan asks for", async () => {
    const { answer } = await planned({ lessons: 9 });

    const spec = {
      canDo: "Do it",
      description: "Covers it.",
      estimatedMinutes: 3,
      skills: [{ description: "Does it.", name: "Do it" }],
      title: "One part",
    };

    const split = await planLessonSplits({
      homeChapterId: answer.chapterId,
      lessonId: answer.lessonIds[0] ?? "",
      provenance: PROVENANCE,
      scope: {
        generalGoal: null,
        language: "en",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
      specs: [spec, spec, spec, spec] as unknown as Parameters<typeof planLessonSplits>[0]["specs"],
      workflowRunId: "splitting",
    });

    expect(split?.splits.lessons).toHaveLength(1);
  });

  it("opens on the person's own numbers, stays there through a replan, and is made once", async () => {
    const { answer, goalId, sourceId, user } = await planned();
    const { lessonId, written } = await writeFirstStopInSteps(goalId);

    expect(written.steps[0]?.content).toMatchObject({
      visual: { fileId: sourceId, series: [{ values: [900, 48_213, 8200] }], source: null },
    });

    const lessonIds = [lessonId, ...answer.lessonIds];

    await expect(listPlanLessons(goalId)).resolves.toStrictEqual(lessonIds);

    const [, second] = await prisma.orm.public.PlanItem.where((row) =>
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    )
      .orderBy((row) => row.position.asc())
      .all();

    expect(second?.kind).toBe("lesson");
    await expect(findFirstStop({ goalId })).resolves.toBeNull();

    await found(prisma.orm.public.Plan.where({ goalId }).updateAll({ inputsKey: "stale" }));
    await refreshGoalPath({ goalId });

    await expect(listPlanLessons(goalId)).resolves.toStrictEqual(lessonIds);

    await expect(prisma.orm.public.Lesson.where({ id: lessonId }).first()).resolves.toMatchObject({
      ownerId: user.id,
      visibility: "private",
    });

    await expect(prisma.orm.public.Goal.where({ id: goalId }).first()).resolves.toMatchObject({
      openingLessonId: lessonId,
    });
  });

  it("names the person's file under their numbers, and nowhere else its screens are read", async () => {
    const { brand, goalId, requestId, sourceId, user } = await planned();
    const { lessonId } = await writeFirstStopInSteps(goalId);
    mockVisitor({ organizationId: brand.organizationId, user });

    await expect(readFirstScreen(lessonId)).resolves.toMatchObject({
      content: { visual: { fileId: sourceId, fileName: "zebra-invoices.csv" } },
    });

    const access = await getLessonQuestionAccess({ lessonId, userId: user.id });

    if (access.status !== "ready") {
      throw new Error("The tutor can't open the lesson.");
    }

    const lesson = await loadQuestionLessonContext(access.lesson);

    const [saved, asked, seen] = await Promise.all([
      prisma.orm.public.Lesson.where({ id: lessonId }).include("steps").first(),
      buildLibraryQuestionContextSnapshot({
        context: { kind: "lesson" },
        learner: { organizationId: brand.organizationId, userId: user.id },
        lesson,
      }),
      getBrandRequest({ requestId }),
    ]);

    expect(asked).toMatchObject({ status: "ready" });
    expect(JSON.stringify([saved, asked, seen])).not.toContain("zebra-invoices");

    // Without the file, the numbers are still theirs, never an example.
    await found(prisma.orm.public.Source.where({ id: sourceId }).updateAll({ ownerId: null }));
    const unnamed = await readFirstScreen(lessonId);

    expect(unnamed).toMatchObject({ content: { visual: { fileId: sourceId } } });
    expect(JSON.stringify(unnamed)).not.toContain("zebra-invoices");
  });

  it("can be studied from its first stop to its last lesson, with a replan on the way", async () => {
    const { answer, brand, goalId, user } = await planned();
    const { lessonId: firstStopId } = await writeFirstStopInSteps(goalId);
    const lessonIds = [firstStopId, ...answer.lessonIds];
    await Promise.all(answer.lessonIds.map((lessonId) => writeLesson(lessonId)));
    mockVisitor({ organizationId: brand.organizationId, user });

    for (const [index, lessonId] of lessonIds.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Lessons are studied one after another.
      await study({ goalId, lessonId });

      if (index === 1) {
        // oxlint-disable-next-line no-await-in-loop -- The replan lands between two lessons.
        await found(prisma.orm.public.Plan.where({ goalId }).updateAll({ inputsKey: "stale" }));
        // oxlint-disable-next-line no-await-in-loop -- The replan lands between two lessons.
        await refreshGoalPath({ goalId });
      }
    }

    const items = await prisma.orm.public.PlanItem.where((row) =>
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    )
      .orderBy((row) => row.position.asc())
      .select("kind", "lessonId", "stage", "status")
      .all();

    expect(
      items.flatMap(({ kind, lessonId, status }) =>
        kind === "lesson" ? [{ lessonId, status }] : [],
      ),
    ).toStrictEqual(lessonIds.map((lessonId) => ({ lessonId, status: "done" })));

    // One stage, with its challenge once, at the end.
    expect(new Set(items.map((item) => item.stage)).size).toBe(1);
    expect(items.findIndex((item) => item.kind === "boss")).toBe(items.length - 1);
  });

  it("shows a visitor's problem to nobody else, and still answers the next one who has it", async () => {
    const { answer, brand, problemId, user } = await planned();
    const { organizationId, product } = brand;
    const place = { language: "en", organizationId };

    const lesson = await found(
      prisma.orm.public.Lesson.where({ id: answer.lessonIds[0] ?? "" }).updateAll({
        contentStatus: "completed",
      }),
    );

    const [home, offered, byProblem, byLesson] = await Promise.all([
      getSitePage(place),
      getSiteProduct({ ...place, productSlug: product.slug }),
      searchSite({ ...place, query: "get paid" }),
      searchSite({ ...place, query: lesson.title }),
    ]);

    expect(problemId).not.toBeNull();
    expect(home?.starters).toStrictEqual([]);
    expect(offered?.uses).toStrictEqual([]);
    expect(byProblem.problems).toStrictEqual([]);
    expect(byLesson.lessons).toStrictEqual([]);

    mockNeed({ sameAs: "N1" });

    await expect(readRequestInSteps(await ask({ ...brand, user }))).resolves.toBe(problemId);
  });

  it("starts from what the product's customers already know, shared or one person's alone", async () => {
    const customersKnow = "They send invoices every week.";
    const [brand, user] = await Promise.all([company(), userFixture()]);

    await found(
      prisma.orm.public.Product.where({ id: brand.product.id }).updateAll({ customersKnow }),
    );

    mockAnswer(4);

    for (const isPersonal of [false, true]) {
      mockNeed({ isPersonal });
      // oxlint-disable-next-line no-await-in-loop -- Both read one mocked session.
      const requestId = await ask({ ...brand, user });
      // oxlint-disable-next-line no-await-in-loop -- Both read one mocked session.
      const problemId = await readRequestInSteps(requestId);

      // oxlint-disable-next-line no-await-in-loop -- Both read one mocked session.
      const answer = await answerInSteps(
        problemId ? { id: problemId, kind: "problem" } : { id: requestId, kind: "request" },
      );

      expect(problemId === null).toBe(isPersonal);

      expect(vi.mocked(answerBrandProblem).mock.lastCall?.[0]).toMatchObject({ customersKnow });

      // oxlint-disable-next-line no-await-in-loop -- Both read one mocked session.
      await startBrandPlan({ requestId });

      // oxlint-disable-next-line no-await-in-loop -- Both read one mocked session.
      await expect(loadLessonSpecInputs(answer.lessonIds[0] ?? "")).resolves.toMatchObject({
        prompt: { readersKnow: customersKnow },
      });
    }
  });

  it("is one stage with one fight, even when its opening comes after lesson 1 was studied", async () => {
    const { answer, brand, goalId, user } = await planned();
    const [first = ""] = answer.lessonIds;
    await writeLesson(first);
    mockVisitor({ organizationId: brand.organizationId, user });
    await study({ goalId, lessonId: first });
    await writeFirstStopInSteps(goalId);

    const items = await prisma.orm.public.PlanItem.where((row) =>
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    )
      .orderBy((row) => row.position.asc())
      .select("kind", "stage")
      .all();

    expect(items.filter((item) => item.kind === "lesson")).toHaveLength(5);
    expect(new Set(items.map((item) => item.stage)).size).toBe(1);
    expect(items.map((item) => item.kind).indexOf("boss")).toBe(items.length - 1);
  });

  it("writes only the lesson after the one being studied", async () => {
    const { answer, goalId, user } = await planned();
    const [first = "", second = ""] = answer.lessonIds;

    const prepare = async () => {
      const { lessonIds } = await listGoalPreparation({ goalId, userId: user.id });
      return lessonIds;
    };

    await expect(prepare()).resolves.toStrictEqual([first]);

    await writeFirstStopInSteps(goalId);

    await expect(prepare()).resolves.toStrictEqual([first]);

    await prisma.orm.public.PlanItem.where((row, tools) =>
      and(
        jsonAt(tools, row.facts, ["firstStop"]).eq(true),
        row.plan.some((plan) => plan.goalId.eq(goalId)),
      ),
    ).updateAndCount({ completedAt: new Date(), status: "done" });

    await found(
      prisma.orm.public.Lesson.where({ id: first }).updateAll({ contentStatus: "completed" }),
    );

    await expect(prepare()).resolves.toStrictEqual([second]);
  });

  it("has practice ready for whoever reaches lesson 1 before it's written", async () => {
    const { answer, goalId, user } = await planned();
    const { target, written } = await writeFirstStopInSteps(goalId);
    const input = { explanation: written.explanation, target, workflowRunId: "practice" };
    await savePractice({ ...input, written: await writePractice(input) });

    await expect(
      findReadyPractice({ lessonId: answer.lessonIds[0] ?? "", userId: user.id }),
    ).resolves.toMatchObject({ title: "Spot the crowd" });

    const stranger = await userFixture();

    await expect(
      findReadyPractice({ lessonId: answer.lessonIds[0] ?? "", userId: stranger.id }),
    ).resolves.toBeNull();
  });

  it("gives a guest who makes an account meanwhile the opening made from their words", async () => {
    const { answer, goalId, user } = await planned();
    await found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true }));
    const account = await userFixture();
    const target = await findFirstStop({ goalId });

    if (!target) {
      throw new Error("The plan needs no first stop.");
    }

    const written = await writeFirstStop({ target, workflowRunId: "stop" });
    await linkGuestAccount({ account: { id: account.id }, guestUserId: user.id });

    const { isGuest, lessonId } = await saveFirstStop({ target, workflowRunId: "stop", written });
    await placeFirstStop({ lessonId, target });

    const input = { explanation: written.explanation, target, workflowRunId: "practice" };
    await savePractice({ ...input, written: await writePractice(input) });

    expect(isGuest).toBe(false);

    await expect(
      prisma.orm.public.PlanItem.where((row) =>
        row.plan.some((plan) => plan.goal.some((goal) => goal.userId.eq(account.id))),
      )
        .orderBy((row) => row.position.asc())
        .include("lesson")
        .firstOrThrow(),
    ).resolves.toMatchObject({ lesson: { id: lessonId, ownerId: account.id } });

    await expect(
      findReadyPractice({ lessonId: answer.lessonIds[0] ?? "", userId: account.id }),
    ).resolves.toMatchObject({ title: "Spot the crowd" });
  });

  it("opens again instead of starting twice, for the same request or a later one", async () => {
    const { brand, goalId, requestId, user } = await planned();
    mockVisitor({ organizationId: brand.organizationId, user });

    await expect(startBrandPlan({ requestId })).resolves.toMatchObject({
      goal: { id: goalId },
      status: "existing",
    });
  });
});
