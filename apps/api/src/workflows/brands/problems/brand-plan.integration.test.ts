import { setTimeout } from "node:timers/promises";
import { answerBrandProblem } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { understandBrandNeed } from "@zoonk/ai/tasks/brands/understand-brand-need";
import { writeFirstStopPractice } from "@zoonk/ai/tasks/brands/write-first-stop-practice";
import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { generateQuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { placeHolds } from "@zoonk/core/brands/billing/holds";
import { createTeamCourse } from "@zoonk/core/brands/courses/create-team-course";
import { ensureAnswerCourse } from "@zoonk/core/brands/problems/answer-course";
import { and, countRows, found, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { linkGuestAccount } from "../../../../../../packages/auth/src/guests/link-guest-account";
import {
  getBillPeriod,
  payingCompany,
} from "../../../../../../packages/core/src/_test-utils/company-learner";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { followUpsWorkflow } from "../../follow-ups/follow-ups-workflow";
import { goalContentWorkflow } from "../../goals/goal-content-workflow";
import { startBrandRequestRun } from "./start-brand-request-run";

vi.mock("@zoonk/ai/tasks/brands/answer-brand-problem", () => ({ answerBrandProblem: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/understand-brand-need", () => ({ understandBrandNeed: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/write-first-stop-practice", () => ({
  writeFirstStopPractice: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/write-team-path", () => ({ writeTeamPath: vi.fn() }));

vi.mock("@zoonk/ai/tasks/explain/quick-explanation", () => ({ generateQuickExplanation: vi.fn() }));

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

/** The course looks again this often while its document is read. */
const READING_POLL_MS = 5000;

const CHECK = {
  options: [
    { feedback: "Yes.", isCorrect: true, text: "The due date" },
    { feedback: "No.", isCorrect: false, text: "The logo" },
  ],
  question: "What gets you paid?",
};

async function bringProblem(organizationId: string) {
  const user = await userFixture();

  const request = await prisma.orm.public.OnboardingDraft.create({
    language: "en",
    organizationId,
    prompt: "Nobody pays me",
    timeZone: "UTC",
    userId: user.id,
  });

  return { request, user };
}

/** What starting a plan saves, without the session its own test covers. */
async function startPlan({ request, user }: Awaited<ReturnType<typeof bringProblem>>) {
  const { brandProblemId, organizationId } = await prisma.orm.public.OnboardingDraft.where({
    id: request.id,
  }).firstOrThrow();

  const course = await ensureAnswerCourse({ id: brandProblemId ?? "", kind: "problem" });
  const { chapterId = "", courseId } = course ?? {};

  const goal = await goalFixture({
    brandProblemId,
    details: { courseStart: { chapterId, endChapterId: chapterId } },
    onboardingDraftId: request.id,
    organizationId,
    planRevealedAt: null,
    primaryCourseId: courseId,
    userId: user.id,
  });

  await planFixture({ goalId: goal.id, graph: { skills: [] } });
  const run = await start(goalContentWorkflow, [{ goalId: goal.id }]);
  return { goalId: goal.id, run };
}

function listPlanTitles(goalId: string) {
  return prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    ),
  )
    .orderBy((row) => row.position.asc())
    .select("titleSnapshot")
    .all()
    .then((items) => items.map((item) => item.titleSnapshot));
}

async function writtenPath() {
  return taskResult({
    description: "Send reminders that work.",
    lessons: ["Pick a due date", "Write a reminder", "Send it on time", "See who paid"].map(
      (title) => ({
        canDo: title,
        description: `${title}.`,
        estimatedMinutes: 3,
        skills: [`${title} ${crypto.randomUUID()}`],
        title,
      }),
    ),
    objectives: ["Get paid"],
    skillKeys: [],
    title: "Paid on time",
    tools: [],
  });
}

describe("a company's plan", () => {
  beforeEach(() => {
    vi.mocked(understandBrandNeed)
      .mockReset()
      .mockResolvedValue(
        taskResult({
          fileLine: "",
          isPersonal: false,
          outcome: "helps",
          products: [{ key: "P1", line: "Reminds customers for you" }],
          sameAs: "",
          searchTerms: [],
          summary: "Customers pay late because nobody reminds them.",
          title: "Get every invoice paid",
        }),
      );

    vi.mocked(answerBrandProblem).mockReset().mockImplementation(writtenPath);
    vi.mocked(writeTeamPath).mockReset().mockImplementation(writtenPath);

    vi.mocked(generateQuickExplanation)
      .mockReset()
      .mockResolvedValue(
        taskResult({
          check: CHECK,
          description: "Why nobody pays.",
          goFurther: { overviewCourse: "", relatedQuestions: [] },
          recap: ["One", "Two", "Three"],
          screens: [
            { image: null, text: "Nobody reminds them.", title: "Your late payers" },
            { image: null, text: "So they forget.", title: "Why they forget" },
          ],
          title: "Your late payers",
        }),
      );

    vi.mocked(writeFirstStopPractice)
      .mockReset()
      .mockResolvedValue(taskResult({ questions: [CHECK], title: "Spot a late payer" }));

    vi.mocked(decideLibraryIdentity).mockReset().mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateSearchTerms)
      .mockReset()
      .mockImplementation(async ({ subjects }) =>
        taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
      );
  });

  it("names its lessons once however many bring the problem at once, and opens on the person", async () => {
    const { organization } = await brandSiteFixture();

    const people = await Promise.all([
      bringProblem(organization.id),
      bringProblem(organization.id),
    ]);

    await Promise.all(
      people.map(async ({ request }) => getRun(await startBrandRequestRun(request.id)).returnValue),
    );

    const [first] = people;
    const { goalId, run } = await startPlan(first);

    try {
      const lessons = ["Pick a due date", "Write a reminder", "Send it on time", "See who paid"];

      await vi.waitFor(
        async () => {
          await expect(listPlanTitles(goalId)).resolves.toStrictEqual([
            "Your late payers",
            ...lessons,
          ]);
        },
        { interval: 250, timeout: 20_000 },
      );
    } finally {
      await run.cancel();
    }

    const problems = await prisma.orm.public.BrandProblem.where({
      organizationId: organization.id,
      title: "Get every invoice paid",
    }).all();

    expect(problems).toHaveLength(1);
    expect(answerBrandProblem).toHaveBeenCalledOnce();
  });

  it("answers a guest who makes an account while their request is read", async () => {
    const { organization } = await brandSiteFixture();
    const { request, user } = await bringProblem(organization.id);
    const account = await userFixture();
    await found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true }));

    vi.mocked(understandBrandNeed).mockImplementationOnce(async (...args) => {
      await linkGuestAccount({ account: { id: account.id }, guestUserId: user.id });
      return understandBrandNeed(...args);
    });

    await getRun(await startBrandRequestRun(request.id)).returnValue;

    await expect(
      prisma.orm.public.OnboardingDraft.where({ id: request.id }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "understood", userId: account.id });
  });

  it("opens on the person's own words when a guest makes an account while the plan is written", async () => {
    const { organization } = await brandSiteFixture();
    const asked = await bringProblem(organization.id);
    const guestUserId = asked.user.id;
    const account = await userFixture();
    await found(prisma.orm.public.User.where({ id: guestUserId }).updateAll({ isAnonymous: true }));
    await getRun(await startBrandRequestRun(asked.request.id)).returnValue;

    const explained = await vi.mocked(generateQuickExplanation).getMockImplementation()?.(
      {} as never,
    );

    vi.mocked(generateQuickExplanation).mockImplementation(async () => {
      await linkGuestAccount({ account, guestUserId });
      return explained as never;
    });

    const { goalId, run } = await startPlan(asked);

    try {
      await vi.waitFor(
        async () => {
          const titles = await listPlanTitles(goalId);

          expect(titles[0]).toBe("Your late payers");
        },
        { interval: 250, timeout: 20_000 },
      );
    } finally {
      await run.cancel();
    }

    await expect(
      prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow(),
    ).resolves.toMatchObject({ userId: account.id });
  });

  it("gives back what a request set aside once its lessons are named, or nobody could read it", async () => {
    const { organizationId } = await payingCompany();

    const requests = await Promise.all(
      [1, 2].map(async () => {
        const { request, user } = await bringProblem(organizationId);

        const held = await prisma.transaction((tx) =>
          placeHolds(tx, {
            asks: [{ id: request.id, micros: 120_000, work: "system" }],
            now: new Date(),
            organizationId,
            userId: user.id,
          }),
        );

        const [brandHoldId] = held.status === "held" ? held.ids : [];

        await found(
          prisma.orm.public.OnboardingDraft.where({ id: request.id }).updateAll({ brandHoldId }),
        );

        return request.id;
      }),
    );

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: 240_000n,
    });

    const [answered = "", unread = ""] = requests;
    await getRun(await startBrandRequestRun(answered)).returnValue;

    expect(answerBrandProblem).toHaveBeenCalledOnce();

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: 120_000n,
    });

    vi.mocked(understandBrandNeed).mockRejectedValue(new Error("No model answered"));

    await expect(getRun(await startBrandRequestRun(unread)).returnValue).rejects.toThrow();

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("names the lessons of a problem its company asked to have answered", async () => {
    const { organization, owner } = await brandSiteFixture();

    const problem = await prisma.orm.public.BrandProblem.create({
      answerable: true,
      identityKey: crypto.randomUUID(),
      language: "en",
      organizationId: organization.id,
      summary: "Export my invoices",
      ticketCount: 4,
      title: "Export my invoices",
    });

    const { courseId = "" } = (await ensureAnswerCourse({ id: problem.id, kind: "problem" })) ?? {};

    await prisma.orm.public.FollowUp.create({
      input: { courseId },
      key: courseId,
      kind: "writeBrandCourse",
      userId: owner.id,
    });

    await start(followUpsWorkflow, [{ userId: owner.id }]);

    await vi.waitFor(
      async () => {
        await expect(
          prisma.orm.public.Course.where((row) =>
            row.brandProblems.some((brandProblem) => brandProblem.id.eq(problem.id)),
          )
            .select("outlineStatus")
            .first(),
        ).resolves.toStrictEqual({ outlineStatus: "completed" });
      },
      { interval: 250, timeout: 20_000 },
    );

    await expect(
      countRows(
        prisma.orm.public.ChapterLesson.where((row) =>
          row.chapter.some((chapter) =>
            chapter.homeCourse.some((homeCourse) =>
              homeCourse.brandProblems.some((brandProblem) => brandProblem.id.eq(problem.id)),
            ),
          ),
        ),
      ),
    ).resolves.toBe(4);
  });

  it("names the lessons of a course for the team alone, once its document is read", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;

    const courseId = await createTeamCourse({
      language: "en",
      organizationId,
      title: "Lend a bike",
      userId: owner.id,
    });

    const document = await prisma.orm.public.BrandDocument.create({
      audience: "team",
      organizationId,
      origin: "upload",
      title: "Playbook.pdf",
    });

    await start(followUpsWorkflow, [{ userId: owner.id }]);
    await setTimeout(READING_POLL_MS);

    expect(writeTeamPath).not.toHaveBeenCalled();

    await found(
      prisma.orm.public.BrandDocument.where({ id: document.id }).updateAll({
        readAt: new Date(),
        state: "ready",
      }),
    );

    await vi.waitFor(
      async () => {
        await expect(
          prisma.orm.public.Course.where({ id: courseId })
            .select("outlineStatus", "visibility")
            .first(),
        ).resolves.toStrictEqual({ outlineStatus: "completed", visibility: "private" });
      },
      { interval: 250, timeout: 20_000 },
    );

    await expect(
      countRows(
        prisma.orm.public.Lesson.where((row) =>
          and(
            row.homeChapter.some((homeChapter) => homeChapter.homeCourseId.eq(courseId)),
            row.organizationId.eq(organizationId),
            row.visibility.eq("private"),
          ),
        ),
      ),
    ).resolves.toBe(4);
  });
});
