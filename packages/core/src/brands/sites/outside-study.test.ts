import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { answerFromMaterial } from "@zoonk/ai/tasks/material/answer-from-material";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAllowance } from "../../entitlements/get-allowance";
import { readOwnFile } from "../../files/read-own-file";
import { getLearnerSummary } from "../../learner/summary/get-learner-summary";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { stepOfKind } from "../../lesson-player/_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { getLessonVisit, hasStartedLesson } from "../../lesson-player/get-lesson-progress";
import { getPlayableLibraryLesson } from "../../lesson-player/get-playable-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import { answerMaterialQuestion } from "../../library/sources/answer-material-question";
import { getSource } from "../../library/sources/get-source";
import { registerSourceUpload } from "../../library/sources/register-upload";
import { PAGE_BREAK } from "../../library/sources/source-contract";
import { getLearningProfile } from "../../profile/get-learning-profile";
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
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the identity and the session's times.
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
    prisma.brandPerson.create({
      data: { consentedAt: new Date(), currentGoalId: goal.id, organizationId, userId },
    }),
  ]);

  return { goal, organizationId, personal, slug: organization.slug, user: owner };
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

  await prisma.userLearningProfile.update({
    data: { startRevision: randomUUID(), startSourceIds: [payslip.id] },
    where: { userId },
  });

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
  vi.mocked(answerFromMaterial).mockResolvedValueOnce(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the answer.
    { data: { answer: "It leaks.", found: true, refs: [] } } as unknown as Awaited<
      ReturnType<typeof answerFromMaterial>
    >,
  );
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
  beforeEach(() => {
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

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
    const runs = { id: { in: [finished.id, open.id] } };

    await Promise.all([
      prisma.learningEvent.updateMany({ data: { goalId: personal.id }, where: runs }),
      prisma.savedLesson.create({
        data: { goalId: personal.id, lessonId, title: "Saved", userId },
      }),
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
      prisma.milestone.create({ data: { key: "catEye", kind: "glasses", userId } }),
    ]);

    await expect(getAllowance()).resolves.toStrictEqual(before.allowance);

    // Plus changes what they can open there, so only the summary keeps it to itself.
    await prisma.subscription.create({
      data: { plan: "plus", provider: "stripe", referenceId: userId, status: "active" },
    });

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
    await prisma.milestone.create({ data: { key: "catEye", kind: "glasses", userId } });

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
