import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { type Lesson, db, foundRow, sameAs, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { signBrandChanges, signInAs, signInWithPasskey } from "../../_test-utils/brand-member";
import { logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { listCharges, payingCompany } from "../../_test-utils/company-learner";
import { mockSiteSession } from "../../_test-utils/mock-session";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { createGoal } from "../../goals/_utils/create-goal-records";
import { prepareCourseGoalPlan } from "../../goals/prepare-course-goal-plan";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { claimLibraryGeneration } from "../../library/claims/generation-claim";
import { completeLessonContent } from "../../library/generation/lesson-generation-state";
import { currentSteps } from "../../library/lessons/_test-utils/current-steps";
import { draftChapterCovers, saveChapterCovers } from "../../library/lessons/lesson-cover-writing";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { listCoversAhead } from "../../lookahead/covers-ahead";
import { LISTED_COURSE } from "../academy/listed-course";
import { LESSON_GUIDE } from "../capabilities/_utils/lesson-guide";
import { STARTS_AT_LESSON_ONE } from "../courses/company-start";
import { saveConsent } from "../sites/_utils/save-consent";
import { approveBrandChanges } from "./decide-brand-changes";
import { getBrandChangeReview } from "./get-brand-change-review";
import { checkBrandChanges, proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges, undoBrandChanges } from "./publish-brand-changes";

vi.mock("@zoonk/ai/tasks/lessons/lesson-covers", () => ({ generateLessonCovers: vi.fn() }));

type Company = Awaited<ReturnType<typeof payingCompany>> & {
  owner: { email: string; id: string; name: string };
};

const RUN = "run-of-ours";

type Guided = { ideas: object[]; screens: { content?: object; kind: string }[] };

/** What the guide shows an AI has to work as it is, so these tests write with it. */
const [LESSON, ...ACTIVITIES] = LESSON_GUIDE.split("\n")
  .filter((line) => line.startsWith("{"))
  .map((line): unknown => JSON.parse(line));

const screens = LESSON as Guided;
const TITLE = "Saddle height";
const OUTLINE = { description: "What a loan bike needs.", title: "Before you lend a bike" };

function course(lessons: object[], extra: object = {}) {
  return {
    create: {
      chapters: [{ description: "Get the bike ready.", lessons, title: "Before you ride" }],
      description: "Everything before a first ride.",
      language: "en",
      title: "Your first ride",
      ...extra,
    },
    model: "Course",
  };
}

/** The company's AI suggests a change through its own login. */
async function suggest({ organizationId, owner }: Company, change: object) {
  await logInCommandLine(owner);

  const result = await proposeBrandChanges({
    input: { fixes: [{ changes: [change] }] },
    organizationId,
  });

  sendNoToken();

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  return result.batchId;
}

async function refusalOf({ organizationId, owner }: Company, change: object): Promise<string> {
  await logInCommandLine(owner);

  const result = await checkBrandChanges({
    input: { fixes: [{ changes: [change] }] },
    organizationId,
  });

  sendNoToken();
  return result.status === "invalid" ? result.message : result.status;
}

async function approve({ organizationId, owner }: Company, batchId: string) {
  const key = await signInWithPasskey(owner);
  return approveBrandChanges(await signBrandChanges({ batchId, key, organizationId }));
}

async function findLessons({ organizationId }: Company): Promise<Lesson[]> {
  return db.query.lessons.findMany({
    orderBy: { title: "asc" },
    where: { homeChapter: { homeCourse: { title: "Your first ride" } }, organizationId },
  });
}

async function findLesson(company: Company): Promise<Lesson> {
  const [lesson] = await findLessons(company);

  if (!lesson) {
    throw new Error("Expected a lesson");
  }

  return lesson;
}

/** A course whose one lesson is only its title, as our own AI would find it. */
async function unwrittenLesson(company: Company) {
  await approve(company, await suggest(company, course([OUTLINE])));
  return findLesson(company);
}

/** Another in the same chapter, which nobody wrote either. */
async function addLesson(company: Company, { homeChapterId }: Lesson) {
  const create = { ...OUTLINE, chapterId: homeChapterId, title: "Check the brakes" };
  await approve(company, await suggest(company, { create, model: "Lesson" }));

  return db.query.lessons
    .findFirst({ where: { homeChapterId: sameAs(homeChapterId), title: create.title } })
    .then(foundRow);
}

function write(lessonId: string, version = 0) {
  const { ideas, screens: list } = screens;
  return { id: lessonId, model: "Lesson", setScreens: { ideas, screens: list, version } };
}

function claim(lessonId: string) {
  return claimLibraryGeneration({ id: lessonId, target: "lessonContent", workflowRunId: RUN });
}

/** Someone with a plan on it, as people who started one from the company's page have. */
async function customerOf({ organizationId }: Company, title: string) {
  const [user, { id: courseId }] = await Promise.all([
    userFixture(),
    db.query.courses
      .findFirst({ where: { academyCourse: LISTED_COURSE, organizationId, title } })
      .then(foundRow),
  ]);

  // Its notice comes before anything else there.
  await saveConsent({ organizationId, userId: user.id });
  mockSiteSession({ organizationId, userId: user.id });

  const viewer = await getEntitlementViewer();

  if (!viewer) {
    throw new Error("Expected a session at the company's site");
  }

  const goalId = crypto.randomUUID();

  await createGoal({
    courseStart: { country: null, courseId, details: { chapterId: null } },
    draft: {
      details: STARTS_AT_LESSON_ONE,
      displayName: title,
      kind: "learn",
      language: "en",
      primaryCourseId: courseId,
      prompt: title,
      title,
    },
    id: goalId,
    input: { timeZone: "UTC" },
    organizationId,
    select: true,
    testedLanguage: null,
    userId: user.id,
    viewer,
  });

  await prepareCourseGoalPlan({ goalId });
  return { goalId, user };
}

async function writeCoversAhead(goalId: string): Promise<number> {
  const ahead = await listCoversAhead(goalId);
  const chapterIds = ahead?.chapterIds ?? [];

  for (const chapterId of chapterIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each chapter's draft is saved before the next.
    const covers = await draftChapterCovers({
      analytics: { goalId },
      chapterId,
      guestId: ahead?.guestId ?? null,
      workflowRunId: RUN,
    });

    if (covers) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await saveChapterCovers(covers);
    }
  }

  return chapterIds.length;
}

/** Answers every question, the first time wrong, then finishes. */
async function study({ goalId, lessonId }: { goalId: string; lessonId: string }) {
  const started = await startLibraryLesson({ input: { goalId, timeZone: "UTC" }, lessonId });

  if (started.status !== "started") {
    throw new Error(`Expected a run, got ${started.status}`);
  }

  const { runId } = started.run;
  const steps = await currentSteps(lessonId);
  const check = steps.find((step) => step.kind === "check");

  for (const optionId of ["b", "a"]) {
    // oxlint-disable-next-line no-await-in-loop -- One answer after the other, as a person gives them.
    await checkLessonStep({
      input: {
        answer: { kind: "check", optionId },
        attemptId: crypto.randomUUID(),
        durationMs: 4000,
        runId,
        timeZone: "UTC",
      },
      stepId: check?.id ?? "",
    });
  }

  return completeLibraryLesson({ input: { runId, timeZone: "UTC" }, lessonId });
}

async function payingBrand(): Promise<Company> {
  const site = await payingCompany();
  const owner = await userFixture();

  await db
    .insert(tables.members)
    .values({ organizationId: site.organizationId, role: "owner", userId: owner.id });

  return { ...site, owner };
}

function withScreens(list: unknown[]) {
  return course([{ ...OUTLINE, screens: list, title: TITLE }]);
}

describe("lessons a company's own AI writes", () => {
  it("are ready once approved, and bill only a finish and the cover we write", async () => {
    const theirs = await payingBrand();
    const batchId = await suggest(theirs, course([screens]));
    await signInAs(theirs.owner);

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        {
          items: expect.arrayContaining([
            expect.objectContaining({
              kind: "outline",
              lessons: [expect.objectContaining({ screens: 5 })],
            }),
          ]),
          media: "ready",
        },
      ],
      newLessonsCents: 0,
    });

    await expect(approve(theirs, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    const lesson = await findLesson(theirs);
    const steps = await currentSteps(lesson.id);
    const question = steps.find((step) => step.kind === "check")?.item;

    expect(lesson.contentStatus).toBe("completed");
    expect(steps.map((step) => step.kind)).toStrictEqual(screens.screens.map(({ kind }) => kind));

    // What practice asks later, with why each option is right or wrong.
    expect(question).toMatchObject({
      format: "multipleChoice",
      organizationId: theirs.organizationId,
      retiredAt: null,
    });

    await expect(claim(lesson.id)).resolves.toBe("completed");

    const { goalId, user } = await customerOf(theirs, "Your first ride");

    const cover = {
      coverLine: "The saddle sits low, and every hill hurts.",
      setTitle: "Fit the bike",
    };

    vi.mocked(generateLessonCovers).mockResolvedValue(
      taskResult([{ line: cover.coverLine, picture: null, setTitle: cover.setTitle }]),
    );

    await expect(writeCoversAhead(goalId)).resolves.toBe(1);
    await expect(findLesson(theirs)).resolves.toMatchObject(cover);

    const renamed = { description: "Set it once.", title: "Set the saddle" };
    const rename = { id: lesson.id, model: "Lesson", set: renamed };

    await signInAs(theirs.owner);

    await publishBrandChanges({
      input: { fixes: [{ changes: [rename] }] },
      organizationId: theirs.organizationId,
    });

    await approve(
      theirs,
      await suggest(theirs, { ...rename, set: { title: "Set the saddle right" } }),
    );

    await expect(findLesson(theirs)).resolves.toMatchObject({
      ...cover,
      description: renamed.description,
      title: "Set the saddle right",
    });

    await expect(writeCoversAhead(goalId)).resolves.toBe(0);

    expect(generateLessonCovers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ holdId: expect.any(String) }),
      }),
    );

    mockSiteSession({ organizationId: theirs.organizationId, userId: user.id });

    await expect(study({ goalId, lessonId: lesson.id })).resolves.toMatchObject({
      status: "completed",
    });

    const [holds, charges, owed] = await Promise.all([
      db.query.brandHolds.findMany({ where: { organizationId: theirs.organizationId } }),
      listCharges(theirs.organizationId),
      db.query.followUps.findMany({
        where: {
          kind: { in: ["makeChapterMindMap", "writeLesson", "writeSecondTake"] },
          userId: { in: [theirs.owner.id, user.id] },
        },
      }),
    ]);

    // Making a plan sets a little aside too, and so does the cover. None is for writing the lesson.
    const held = new Set(holds.map((hold) => hold.workKey.split(":")[0]));

    expect(held).toStrictEqual(new Set(["finish", "goal", "system"]));
    expect(charges.map((charge) => charge.kind)).toStrictEqual(["lesson"]);
    expect(owed).toStrictEqual([]);
  });

  it("never write over a lesson ours is writing, nor ours over theirs", async () => {
    const theirs = await payingBrand();
    const lesson = await unwrittenLesson(theirs);
    const batchId = await suggest(theirs, write(lesson.id));

    await expect(claim(lesson.id)).resolves.toBe("claimed");
    await expect(approve(theirs, batchId)).resolves.toMatchObject({ fixes: [{ status: "stale" }] });

    await expect(completeLessonContent({ lessonId: lesson.id, workflowRunId: RUN })).resolves.toBe(
      true,
    );

    await expect(refusalOf(theirs, write(lesson.id, 7))).resolves.toContain("version: expected 0");

    const other = await addLesson(theirs, lesson);
    const second = await suggest(theirs, write(other.id));
    const key = await signInWithPasskey(theirs.owner);

    const signed = await signBrandChanges({
      batchId: second,
      key,
      organizationId: theirs.organizationId,
    });

    const [decided, claimed] = await Promise.all([approveBrandChanges(signed), claim(other.id)]);
    const applied = "fixes" in decided && decided.fixes[0]?.status === "applied";

    expect(claimed).toBe(applied ? "completed" : "claimed");
    await expect(currentSteps(other.id)).resolves.toHaveLength(applied ? 5 : 0);
  });

  it("go back to a lesson nobody wrote when undone, and come back when that's undone", async () => {
    const theirs = await payingBrand();
    const lesson = await unwrittenLesson(theirs);
    const batchId = await suggest(theirs, write(lesson.id));
    await approve(theirs, batchId);
    await signInAs(theirs.owner);

    const undone = await undoBrandChanges({
      input: { batchId },
      organizationId: theirs.organizationId,
    });

    expect(undone).toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(findLesson(theirs)).resolves.toMatchObject({
      contentStatus: "pending",
      summary: null,
    });

    await expect(currentSteps(lesson.id)).resolves.toStrictEqual([]);

    await undoBrandChanges({
      input: { batchId: "batchId" in undone ? undone.batchId : "" },
      organizationId: theirs.organizationId,
    });

    await expect(findLesson(theirs)).resolves.toMatchObject({ contentStatus: "completed" });
    await expect(currentSteps(lesson.id)).resolves.toHaveLength(5);
  });

  it("keep what the company wrote beside a screen when its words change", async () => {
    const theirs = await payingBrand();
    await approve(theirs, await suggest(theirs, course([{ ...OUTLINE, ...screens }])));
    const lesson = await findLesson(theirs);
    const steps = await currentSteps(lesson.id);
    const screen = steps.find(({ kind }) => kind === "explanation");
    const answer = "Raise it until your leg is straight.";
    const create = { answer, stepId: screen?.id, suggestion: "simpler" };
    const batchId = await suggest(theirs, { create, model: "TutorSharedAnswer" });

    await signInAs(theirs.owner);

    // A lesson has many screens, so the approver is told which one it answers.
    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [{ items: [{ after: "A low saddle hurts" }, {}, {}, { after: answer }] }],
    });

    await approve(theirs, batchId);

    const set = { content: { text: "Her saddle is too low.", title: "A low saddle hurts" } };
    await approve(theirs, await suggest(theirs, { id: screen?.id, model: "Step", set }));

    const list = steps.map(({ id }) => ({
      id,
      ...(id === screen?.id && { content: { text: "It's too low.", title: "Low" } }),
    }));

    const setScreens = { screens: list, version: 1 };
    await approve(theirs, await suggest(theirs, { id: lesson.id, model: "Lesson", setScreens }));

    await expect(
      db.query.tutorSharedAnswers.findMany({
        columns: { answer: true },
        where: { step: { ...CURRENT_STEPS, lessonId: lesson.id } },
      }),
    ).resolves.toStrictEqual([{ answer }]);
  });

  it("are refused, naming the lesson, the screen and the fix, when nobody could learn from them", async () => {
    const theirs = await payingBrand();
    const [hook, explanation, worked, check] = screens.screens;

    const activities = ACTIVITIES.map((content) => ({ content, kind: "activity" }));

    await expect(refusalOf(theirs, withScreens(activities))).resolves.toBe("checked");

    const messages = [
      await refusalOf(theirs, withScreens([hook, explanation])),
      await refusalOf(theirs, withScreens([check, { kind: "vocabulary", word: "saddle" }])),
      await refusalOf(
        theirs,
        withScreens([check, { ...explanation, content: { text: "a".repeat(1300) } }]),
      ),
      await refusalOf(
        theirs,
        withScreens([
          worked,
          {
            content: {
              options: [
                { isCorrect: false, reason: "No.", text: "One" },
                { isCorrect: false, reason: "No.", text: "Two" },
              ],
              question: "Which?",
            },
            kind: "check",
          },
        ]),
      ),
      await refusalOf(
        theirs,
        withScreens([check, { content: { question: "Why?" }, kind: "typedAnswer" }]),
      ),
    ];

    expect(messages).toStrictEqual([
      expect.stringMatching(/"Saddle height" screens: .*Add a check/u),
      expect.stringMatching(/"Saddle height" screens\[1\]\.kind: vocabulary .*Use hook/u),
      expect.stringMatching(/"Saddle height" screens\[1\]: .*too long/u),
      expect.stringMatching(/"Saddle height" screens\[1\]\.content: .*one option must be correct/u),
      expect.stringMatching(/"Saddle height" screens\[1\]\.kind: .*Ask it with a check/u),
    ]);
  });

  it("never turn a screen that's there into one our AI answers for each person", async () => {
    const theirs = await payingBrand();
    const activity = { content: ACTIVITIES[0], kind: "activity" };
    const lesson = { ...OUTLINE, ...screens, screens: [...screens.screens, activity] };
    await approve(theirs, await suggest(theirs, course([lesson])));

    const { id } = await findLesson(theirs);
    const saved = await currentSteps(id);

    const refusalOfEdit = async (kind: string, content: object) => {
      const screen = saved.find((step) => step.kind === kind);
      const edited = { ...(screen?.content as object), ...content };

      return refusalOf(theirs, {
        id,
        model: "Lesson",
        setScreens: { screens: [{ content: edited, id: screen?.id }], version: 1 },
      });
    };

    await expect(refusalOfEdit("activity", { template: "shortWriting" })).resolves.toMatch(
      /content\.template: our AI would check each answer/u,
    );

    await expect(
      refusalOfEdit("explanation", { exampleLineSlot: { line: "You ride home." } }),
    ).resolves.toMatch(/content\.exampleLineSlot: leave it out/u);
  });

  it("fit a whole course in one suggestion, applied in one go", async () => {
    const theirs = await payingBrand();

    const list = [
      ...screens.screens.slice(0, 4),
      ...screens.screens.slice(1, 4),
      ...screens.screens.slice(1, 3),
      { kind: "summary" },
    ];

    const chapters = Array.from({ length: 4 }, (_, chapter) => ({
      description: "One part of it.",
      lessons: Array.from({ length: 5 }, (_unused, lesson) => ({
        ...screens,
        screens: list,
        title: `Lesson ${String(chapter)}.${String(lesson)}`,
      })),
      title: `Chapter ${String(chapter)}`,
    }));

    const batchId = await suggest(theirs, course([], { chapters }));
    const started = performance.now();

    await expect(approve(theirs, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    // The transaction that applies it ends at five seconds.
    expect(performance.now() - started).toBeLessThan(4000);

    const lessons = await findLessons(theirs);

    expect(lessons).toHaveLength(20);
    expect(lessons.every((lesson) => lesson.contentStatus === "completed")).toBe(true);
  });
});
