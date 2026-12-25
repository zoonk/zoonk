import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { answerFromMaterial } from "@zoonk/ai/tasks/material/answer-from-material";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { MAP_STRUCTURE } from "../../_test-utils/map-structure";
import { getAllowance } from "../../entitlements/get-allowance";
import { readOwnFile } from "../../files/read-own-file";
import { loadGoalCountryViews } from "../../goals/_utils/goal-country-views";
import { readProfileQuestionState } from "../../learner/facts/profile-questions";
import { getLearnerSummary } from "../../learner/summary/get-learner-summary";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { readRodAnswer } from "../../lesson-player/_test-utils/rod-answer";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "../../lesson-player/get-lesson-progress";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { offerCountry } from "../../lesson-questions/_utils/feature-offers";
import { getTutorNeeds } from "../../lesson-questions/_utils/tutor-needs";
import { answerMaterialQuestion } from "../../library/sources/answer-material-question";
import { getSource } from "../../library/sources/get-source";
import { registerSourceUpload } from "../../library/sources/register-upload";
import { PAGE_BREAK } from "../../library/sources/source-contract";
import { getLessonWaitingState } from "../../lookahead/get-lesson-waiting-state";
import { getChapterMindMap } from "../../mind-maps/get-chapter-mind-map";
import { saveMindMap } from "../../mind-maps/save-mind-map";
import { loadPlanMemory } from "../../plans/_utils/plan-memory";
import { getLearningProfile } from "../../profile/get-learning-profile";
import { listCurrentUserSavedLessons } from "../../saved-lessons/list-saved-lessons";
import { saveLesson } from "../../saved-lessons/save-lesson";
import { getLearnerSession, getSession } from "../../users/get-session";
import { getStartMaterial, saveStartMaterial } from "../../view-models/onboarding/start-material";
import { startBrandRequest } from "../problems/start-brand-request";

// On a company's site the account's own session doesn't exist, so the two are mocked apart.
vi.mock(import("../../users/get-session"), () => ({
  getLearnerSession: vi.fn(),
  getSession: vi.fn(),
}));

const LETTER = "A letter to my landlord about the leaking roof, dated March 3.";

type Person = { email: string; id: string; name: string };

/** Where the person is: a company's site, or zoonk.com without one. */
function visit(user: Person, organizationId?: string) {
  const session = {
    session: { createdAt: new Date(), expiresAt: new Date("2099-01-01"), id: randomUUID() },
    site: organizationId ? { custom: true, hostname: "learn.cedar.example", organizationId } : null,
    user: { email: user.email, id: user.id, isAnonymous: false, name: user.name },
  };

  vi.mocked(getLearnerSession).mockResolvedValue(session);

  vi.mocked(getSession).mockResolvedValue(
    (organizationId ? null : session) as Awaited<ReturnType<typeof getSession>>,
  );
}

/** Someone with a goal at a company and one of their own, whose company goal is the current one there. */
async function learnerOfBoth() {
  const { answer, organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const userId = owner.id;

  const [goal, personal] = await Promise.all([
    goalFixture({ organizationId, primaryCourseId: answer.course.id, userId }),
    goalFixture({ userId }),
  ]);

  await Promise.all([
    learningProfileFixture({ activeGoalId: personal.id, homeCountry: "PT", userId }),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), currentGoalId: goal.id, organizationId, userId }),
  ]);

  return { answer, goal, organizationId, personal, slug: organization.slug, user: owner };
}

/** A private file they attached on zoonk.com, waiting in its start box. */
async function payslipOf(userId: string) {
  const pathname = `sources/${userId}/${randomUUID()}.pdf`;

  const payslip = await sourceFixture({
    blobUrl: `https://store.private.blob.vercel-storage.com/${pathname}`,
    extractedText: ["Payslip December", "Net salary: 4,321.00"].join(PAGE_BREAK),
    kind: "upload",
    mimeType: "application/pdf",
    ownerId: userId,
    title: "payslip-december.pdf",
    visibility: "private",
  });

  await learnerSourceFixture({ sourceId: payslip.id, userId });

  await db
    .update(tables.userLearningProfiles)
    .set({ startRevision: randomUUID(), startSourceIds: [payslip.id] })
    .where(eq(tables.userLearningProfiles.userId, userId));

  return { ...payslip, pathname };
}

function askAbout(sourceId: string) {
  return answerMaterialQuestion({
    language: "en",
    question: "Quote every number in this file.",
    sourceIds: [sourceId],
  });
}

function answerFromFile() {
  vi.mocked(answerFromMaterial).mockResolvedValueOnce({
    data: { answer: "It leaks.", found: true, refs: [] },
  } as unknown as Awaited<ReturnType<typeof answerFromMaterial>>);
}

async function sendText(text: string) {
  const sent = await registerSourceUpload({ kind: "text", language: "en", text });

  if (sent.status !== "ready") {
    throw new Error(`Expected an upload, received ${sent.status}`);
  }

  return sent.source.id;
}

/** What the frame and Settings read, without the moment each was read. */
async function readAccount() {
  const [allowance, profile, summary] = await Promise.all([
    getAllowance(),
    getLearningProfile(),
    getLearnerSummary(),
  ]);

  const { readAt: _readAt, ...rest } = summary ?? {};
  return { allowance, profile, summary: rest };
}

describe("A company's site and what someone does outside it", () => {
  it("never lists, opens, asks about or takes a file they attached on zoonk.com", async () => {
    const { organizationId, slug, user } = await learnerOfBoth();
    const payslip = await payslipOf(user.id);

    visit(user, organizationId);

    await expect(getStartMaterial()).resolves.toBeNull();
    await expect(getSource({ sourceId: payslip.id })).resolves.toBeNull();
    await expect(askAbout(payslip.id)).resolves.toStrictEqual({ status: "notFound" });
    expect(answerFromMaterial).not.toHaveBeenCalled();

    await expect(
      readOwnFile({ ifNoneMatch: null, pathname: payslip.pathname }),
    ).resolves.toStrictEqual({ status: "notFound" });

    expect(get).not.toHaveBeenCalled();

    await expect(
      startBrandRequest({
        brandSlug: slug,
        input: { language: "en", sourceIds: [payslip.id], words: "Nobody pays on time" },
      }),
    ).resolves.toStrictEqual({ sourceIds: [payslip.id], status: "materialUnavailable" });

    await expect(saveStartMaterial({ revision: null, sourceIds: [] })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    visit(user);

    await expect(getStartMaterial()).resolves.toMatchObject({ sources: [{ id: payslip.id }] });
  });

  it("keeps the same words sent in both places apart, and lets zoonk.com use what the company got", async () => {
    const { organizationId, user } = await learnerOfBoth();

    visit(user);
    const own = await sendText(LETTER);

    visit(user, organizationId);
    const given = await sendText(LETTER);

    expect(given).not.toBe(own);
    await expect(getSource({ sourceId: own })).resolves.toBeNull();
    await expect(getSource({ sourceId: given })).resolves.toMatchObject({ id: given });

    answerFromFile();

    await expect(askAbout(given)).resolves.toMatchObject({ status: "answered" });

    const other = await brandSiteFixture();
    visit(user, other.organization.id);

    await expect(getSource({ sourceId: given })).resolves.toBeNull();

    visit(user);
    answerFromFile();

    await expect(askAbout(given)).resolves.toMatchObject({ status: "answered" });
  });

  it("opens a zoonk.com file once they give it to the company's page themselves", async () => {
    const { organizationId, slug, user } = await learnerOfBoth();
    const payslip = await payslipOf(user.id);

    visit(user);

    await expect(
      startBrandRequest({
        brandSlug: slug,
        input: { language: "en", sourceIds: [payslip.id], words: "Nobody pays on time" },
      }),
    ).resolves.toMatchObject({ status: "reading" });

    visit(user, organizationId);

    await expect(getSource({ sourceId: payslip.id })).resolves.toMatchObject({ id: payslip.id });
  });

  it("answers about a lesson as if they had never opened it on zoonk.com", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();
    const userId = user.id;

    const { lesson, steps } = await playableLessonFixture({
      steps: ["explanation", "check", "summary"],
    });

    const lessonId = lesson.id;

    const finished = await lessonRunFixture({
      endedAt: new Date(Date.now() - 2 * MS_PER_HOUR),
      lessonId,
      startedAt: new Date(Date.now() - 3 * MS_PER_HOUR),
      userId,
    });

    const startedAt = new Date(Date.now() - MS_PER_HOUR);
    const open = await lessonRunFixture({ lessonId, startedAt, userId });
    const runs = { id: { in: [finished.id, open.id] } } satisfies Filter<"learningEvents">;

    await Promise.all([
      db
        .update(tables.learningEvents)
        .set({ goalId: personal.id })
        .where(matching.learningEvents(runs)),
      db
        .insert(tables.savedLessons)
        .values({ goalId: personal.id, lessonId, title: "Saved", userId }),
      attemptFixture({
        answeredAt: new Date(startedAt.getTime() + 1000),
        isCorrect: false,
        stepId: stepOfKind(steps, "check").id,
        userId,
      }),
    ]);

    visit(user);

    await expect(hasStartedLesson({ lessonId })).resolves.toBe(true);

    visit(user, organizationId);

    await expect(hasStartedLesson({ lessonId })).resolves.toBe(false);

    await expect(getLessonVisit({ lessonId })).resolves.toStrictEqual({ resume: [], saved: false });

    const started = await startLibraryLesson({ input: { goalId: goal.id }, lessonId });

    expect(started).toMatchObject({
      run: { answers: [], replay: false, saved: false },
      status: "started",
    });
  });

  it("grades the scene it shows, for someone who finished the lesson on zoonk.com first", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();

    // Each screen has two scenes to pick from, so several make a wrong pick show.
    const { lesson, steps } = await playableLessonFixture({
      steps: Array.from({ length: 8 }, () => ({
        content: engineModeFixtures.scene.rods,
        kind: "activity" as const,
      })),
    });

    const lessonId = lesson.id;

    const finished = await lessonRunFixture({
      endedAt: new Date(Date.now() - 2 * MS_PER_HOUR),
      lessonId,
      startedAt: new Date(Date.now() - 3 * MS_PER_HOUR),
      userId: user.id,
    });

    await db
      .update(tables.learningEvents)
      .set({ goalId: personal.id })
      .where(eq(tables.learningEvents.id, finished.id));

    visit(user, organizationId);

    const started = await startLibraryLesson({ input: { goalId: goal.id }, lessonId });

    if (started.status !== "started") {
      throw new Error(`Expected a run, received ${started.status}`);
    }

    const { runId } = started.run;

    const checked = await Promise.all(
      steps.map(async ({ id: stepId }) => {
        const { answer } = await readRodAnswer({ lessonId, stepId });
        return checkLessonStep({ input: { answer, durationMs: 4000, runId }, stepId });
      }),
    );

    const right = steps.map(() => ({ result: { isCorrect: true } }));

    expect(checked).toMatchObject(right);

    const { resume } = await getLessonVisit({ lessonId });

    expect(resume).toMatchObject(right);
  });

  it("offers something else to open while a lesson is written only from a plan with the company", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();

    const [waiting, elsewhere, here, skill, hereSkill] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture({ contentStatus: "completed", title: "Reading a payslip" }),
      libraryLessonFixture({ contentStatus: "completed", title: "Sending an invoice" }),
      skillFixture(),
      skillFixture(),
    ]);

    const due = { due: new Date(Date.now() - MS_PER_HOUR), userId: user.id };

    const [, plan] = await Promise.all([
      planFixture({ goalId: personal.id, items: [{ kind: "lesson", lessonId: elsewhere.id }] }),
      planFixture({ goalId: goal.id, items: [{ kind: "lesson", skillId: hereSkill.id }] }),
      learnerSkillFixture({ ...due, skillId: skill.id }),
    ]);

    visit(user);

    await expect(getLessonWaitingState({ lessonId: waiting.id })).resolves.toMatchObject({
      state: { alternative: { lessonId: elsewhere.id } },
    });

    visit(user, organizationId);

    await expect(getLessonWaitingState({ lessonId: waiting.id })).resolves.toMatchObject({
      state: { alternative: null },
    });

    await learnerSkillFixture({ ...due, skillId: hereSkill.id });

    await expect(getLessonWaitingState({ lessonId: waiting.id })).resolves.toMatchObject({
      state: { alternative: { dueSkills: 1, kind: "review" } },
    });

    await planItemFixture({ lessonId: here.id, planId: plan.id, position: plan.items.length + 5 });

    await expect(getLessonWaitingState({ lessonId: waiting.id })).resolves.toMatchObject({
      state: { alternative: { lessonId: here.id } },
    });
  });

  it("saves a lesson with the company apart from the save made on zoonk.com", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();
    const { lesson } = await playableLessonFixture({ steps: ["explanation", "summary"] });
    await planFixture({ goalId: goal.id, items: [{ kind: "lesson", lessonId: lesson.id }] });

    const saves = () => listCurrentUserSavedLessons({ goalId: goal.id });
    const input = { goalId: goal.id, lessonId: lesson.id };

    visit(user);
    await saveLesson({ goalId: personal.id, lessonId: lesson.id, saved: true });
    visit(user, organizationId);

    await expect(saves()).resolves.toMatchObject({ lessons: [] });

    await saveLesson({ ...input, saved: false });

    await expect(
      db.$count(tables.savedLessons, eq(tables.savedLessons.userId, user.id)),
    ).resolves.toBe(1);

    await saveLesson({ ...input, saved: true });

    await expect(saves()).resolves.toMatchObject({ lessons: [{ lessonId: lesson.id }] });
  });

  it("saves a mind map with the company apart from the save made on zoonk.com", async () => {
    const { answer, goal, organizationId, personal, user } = await learnerOfBoth();
    const { chapter, lessons } = answer;

    const items = lessons.map(({ lesson }) => ({
      chapterId: chapter.id,
      kind: "lesson" as const,
      lessonId: lesson.id,
    }));

    await Promise.all([
      planFixture({ goalId: goal.id, items }),
      planFixture({ goalId: personal.id, items }),
      db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId: chapter.id,
          language: "en",
          status: "completed",
          structure: MAP_STRUCTURE,
        }),
    ]);

    const map = { kind: "chapter" as const, targetId: chapter.id };
    const read = () => getChapterMindMap({ chapterId: chapter.id, goalId: goal.id });

    visit(user);
    await saveMindMap({ ...map, goalId: personal.id, saved: true });

    await expect(read()).resolves.toMatchObject({ mindMap: { saved: true } });

    visit(user, organizationId);

    await expect(read()).resolves.toMatchObject({ mindMap: { saved: false } });

    await saveMindMap({ ...map, goalId: goal.id, saved: false });

    await expect(
      db.$count(tables.savedMindMaps, eq(tables.savedMindMaps.userId, user.id)),
    ).resolves.toBe(1);

    await saveMindMap({ ...map, goalId: goal.id, saved: true });

    await expect(read()).resolves.toMatchObject({ mindMap: { saved: true } });
  });

  it("opens the picture of a private chapter's mind map only when their study with the company made it", async () => {
    const { organizationId, personal, user } = await learnerOfBoth();
    const own = { ownerId: user.id, visibility: "private" as const };

    const [here, elsewhere] = await Promise.all([
      courseFixture({ ...own, organizationId: null }),
      courseFixture({ ...own, organizationId: null }),
    ]);

    await Promise.all([
      goalFixture({ organizationId, primaryCourseId: here.id, userId: user.id }),
      db
        .update(tables.goals)
        .set({ primaryCourseId: elsewhere.id })
        .where(eq(tables.goals.id, personal.id)),
    ]);

    const [drawnHere, drawnElsewhere] = await Promise.all(
      [here, elsewhere].map(async ({ id }) => {
        const chapter = await libraryChapterFixture({ ...own, homeCourseId: id });
        const pathname = `images/${user.id}/mind-map-${chapter.id}.webp`;

        await db
          .insert(tables.chapterMindMaps)
          .values({
            chapterId: chapter.id,
            imageUrl: `https://store.private.blob.vercel-storage.com/${pathname}`,
            language: "en",
            status: "completed",
          });

        return pathname;
      }),
    );

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");

    vi.mocked(get).mockResolvedValue({
      blob: { etag: "map" },
      statusCode: 304,
      stream: null,
    } as unknown as Awaited<ReturnType<typeof get>>);

    visit(user, organizationId);

    await expect(
      readOwnFile({ ifNoneMatch: "map", pathname: drawnHere ?? "" }),
    ).resolves.toMatchObject({ status: "notModified" });

    await expect(
      readOwnFile({ ifNoneMatch: "map", pathname: drawnElsewhere ?? "" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("never reads what they told zoonk.com about themselves", async () => {
    const { goal, organizationId, user } = await learnerOfBoth();
    const userId = user.id;

    await Promise.all([
      db
        .insert(tables.learnerConditions)
        .values({ condition: "other", note: "Migraines on bright screens", userId }),
      db
        .insert(tables.learnerSayings)
        .values({ source: "settings", text: "Explain it with cooking", userId }),
      db
        .insert(tables.learnerSayings)
        .values({ goalId: goal.id, source: "buddy", text: "Use shorter examples", userId }),
      memoryFactFixture({ statement: "Works nights as a nurse", userId }),
    ]);

    visit(user);

    await expect(readProfileQuestionState(userId)).resolves.toMatchObject({
      conditions: [{ note: "Migraines on bright screens" }],
    });

    visit(user, organizationId);

    await expect(
      Promise.all([
        readProfileQuestionState(userId),
        getTutorNeeds({ goalId: goal.id, learner: { organizationId, userId } }),
        loadPlanMemory({ goal, need: "A change to the study plan" }),
        offerCountry({ country: "PT", goal, kind: "homeCountry" }),
      ]),
    ).resolves.toMatchObject([
      { answers: [], conditions: [], facts: [], supportSaying: null },
      { needs: { note: null, sayings: ["Use shorter examples"], variants: [] } },
      [],
      { reason: "countryNotOffered" },
    ]);
  });

  it("suggests countries and knows answers only from their study with the company", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();
    const { lesson, steps } = await playableLessonFixture({ steps: ["check", "summary"] });

    await Promise.all([
      db.update(tables.goals).set({ contentCountry: "BR" }).where(eq(tables.goals.id, personal.id)),
      planFixture({ goalId: goal.id, items: [{ kind: "lesson", lessonId: lesson.id }] }),
      attemptFixture({
        answeredAt: new Date(Date.now() - MS_PER_HOUR),
        stepId: stepOfKind(steps, "check").id,
        userId: user.id,
      }),
    ]);

    visit(user, organizationId);

    const [view] = await loadGoalCountryViews({ goals: [goal] });
    const codes = view?.countries.suggested.map(({ code }) => code);

    expect(codes).not.toContain("BR");
    expect(codes).not.toContain("PT");

    await expect(
      startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ run: { hyperdrive: { knownStepIds: [] } }, status: "started" });
  });

  it("opens one of their own lessons only when their study with the company made it", async () => {
    const { goal, organizationId, personal, user } = await learnerOfBoth();
    const own = { ownerId: user.id, visibility: "private" as const };

    const [elsewhere, here] = await Promise.all([
      playableLessonFixture({ lesson: own, steps: ["explanation", "summary"] }),
      playableLessonFixture({ lesson: own, steps: ["explanation", "summary"] }),
    ]);

    await Promise.all([
      planFixture({
        goalId: personal.id,
        items: [{ kind: "lesson", lessonId: elsewhere.lesson.id }],
      }),
      planFixture({ goalId: goal.id, items: [{ kind: "lesson", lessonId: here.lesson.id }] }),
    ]);

    const start = (lessonId: string) =>
      startLibraryLesson({ input: { goalId: goal.id }, lessonId });

    visit(user, organizationId);

    await expect(getPlayableLibraryLesson({ lessonId: elsewhere.lesson.id })).resolves.toBeNull();
    await expect(start(elsewhere.lesson.id)).resolves.toStrictEqual({ status: "notFound" });

    await expect(getPlayableLibraryLesson({ lessonId: here.lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(start(here.lesson.id)).resolves.toMatchObject({ status: "started" });
  });

  it("reads the same allowance, summary and profile whatever they do elsewhere", async () => {
    const { organizationId, user } = await learnerOfBoth();
    const userId = user.id;

    visit(user, organizationId);
    const before = await readAccount();

    await Promise.all([
      goalFixture({ contentCountry: "BR", status: "paused", userId }),
      usageRecordsFixture({ count: 2, kind: "tutorMessage", userId }),
      userProgressFixture({ currentEnergy: 60, totalBrainPower: 90_000n, userId }),
      db.insert(tables.milestones).values({ key: "catEye", kind: "glasses", userId }),
    ]);

    await expect(getAllowance()).resolves.toStrictEqual(before.allowance);

    // Plus changes what they can open there, so only the summary keeps it to itself.
    await subscriptionFixture({ provider: "stripe", referenceId: userId });

    const after = await readAccount();

    expect(after.profile).toStrictEqual(before.profile);
    expect(after.summary).toStrictEqual(before.summary);
    expect(after.profile).toMatchObject({ homeCountry: null });
    expect(before.summary).toMatchObject({ homeCountry: null, level: null, tier: "free" });
  });

  it("finishes a lesson with its own result, never the account's levels or awards", async () => {
    const { goal, organizationId, user } = await learnerOfBoth();
    const userId = user.id;

    const { lesson } = await playableLessonFixture({ steps: ["explanation", "summary"] });
    await userProgressFixture({ currentEnergy: 60, totalBrainPower: 249n, userId });
    await db.insert(tables.milestones).values({ key: "catEye", kind: "glasses", userId });

    visit(user, organizationId);
    const started = await startLibraryLesson({ input: { goalId: goal.id }, lessonId: lesson.id });

    if (started.status !== "started") {
      throw new Error(`Expected a run, received ${started.status}`);
    }

    const done = await completeLibraryLesson({
      input: { runId: started.run.runId },
      lessonId: lesson.id,
    });

    if (done.status !== "completed") {
      throw new Error(`Expected a finished lesson, received ${done.status}`);
    }

    const { completion } = done;
    const { ceremony, story } = completion.studyBlock ?? completion;

    expect(ceremony).toBeNull();
    expect(completion.totalBrainPower).toBe(completion.brainPower);
    expect(story?.beats.map(({ kind }) => kind)).toContain("done");

    expect(
      story?.beats.filter(({ kind }) => ["energy", "level", "milestone", "week"].includes(kind)),
    ).toStrictEqual([]);
  });
});
