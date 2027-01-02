import { randomUUID } from "node:crypto";
import { briefLesson } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { judgePicture } from "@zoonk/ai/tasks/lesson-spec/picture-need";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { judgeTaughtParts } from "@zoonk/ai/tasks/schools/judge-taught-parts";
import { readToolLesson } from "@zoonk/ai/tasks/tool-lesson/read-tool-lesson";
import { repairToolLesson, writeToolLesson } from "@zoonk/ai/tasks/tool-lesson/write-tool-lesson";
import { trackSystemEvent } from "@zoonk/core/analytics/server";
import { getLessonGenerationState } from "@zoonk/core/library/generation/lesson-generation-state";
import { ensureQuickLessons } from "@zoonk/core/library/quick-lessons/quick-lessons";
import {
  admitPlanLessons,
  createPlanGenerationManifest,
} from "@zoonk/core/lookahead/speculative-lessons";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { chapterSkillFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createHook, sleep } from "workflow";
import { getRun, start } from "workflow/api";
import { linkGuestAccount } from "../../../../../packages/auth/src/guests/link-guest-account";
import {
  companyLearner,
  payingCompany,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { toolLesson } from "../../../../../packages/core/src/library/tool-lessons/_test-utils/tool-lesson";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { readPaid, spendOn } from "../../../../../packages/core/src/teams/_test-utils/spend-on";
import { holdForCompany } from "../../../../../packages/core/src/teams/money/hold-for-company";
import { mockHookConflict } from "../../../mocks/workflow";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { recordedLessonFixture } from "../_test-utils/recorded-lesson";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { screensChapterFixture } from "../_test-utils/screens-chapter";
import { getStartMock } from "../_test-utils/start-mock";
import { settleLessonWorkflow } from "../brands/settle-lesson-workflow";
import * as holds from "../brands/steps/hold-steps";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { lessonMarksWorkflow } from "../marks/lesson-marks-workflow";
import { lessonCheckWorkflow } from "../quality/lesson-check-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";
import { goalCoversWorkflow } from "./lesson-covers-workflow";
import * as pictures from "./mark-and-draw";
import * as progress from "./steps/lesson-progress-step";
import * as finishing from "./steps/lesson-ready-steps";
import { writeLessonContentStep } from "./steps/write-lesson-content-step";
import { saveLessonSpecStep } from "./steps/write-lesson-spec-step";

type RecordedSpec = Awaited<ReturnType<typeof generateLessonSpec>>["data"];
type RecordedDraft = Awaited<ReturnType<typeof writeLessonDraft>>["data"];

const recordedSpec = recordedOutput<RecordedSpec>("lesson-spec");
const recordedDraft = recordedOutput<RecordedDraft>("lesson-draft");

async function outlinedLesson(attrs: Parameters<typeof libraryLessonFixture>[0] = {}) {
  const chapter = await screensChapterFixture({ title: "How vaccines train the immune system" });

  const lesson = await recordedLessonFixture({
    homeChapterId: chapter.id,
    level: "overview",
    ...attrs,
  });

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });

  return lesson;
}

async function plannedLesson() {
  const [lesson, user] = await Promise.all([outlinedLesson(), userFixture()]);
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  const item = await planItemFixture({ lessonId: lesson.id, planId: plan.id });
  return { goal, item, lesson };
}

function runOwner({ active }: { active: boolean }) {
  vi.mocked(getRun).mockReturnValue({
    exists: Promise.resolve(true),
    status: Promise.resolve(active ? "running" : "failed"),
  } as unknown as ReturnType<typeof getRun>);
}

function briefedIdea(title: string) {
  return {
    canDo: "Keep a value",
    description: "A name that keeps a value",
    facts: ["A name keeps one value."],
    goal: "Keep a value",
    learner: "Anyone",
    practice: { does: "Changes a value and runs it", tool: "codeRunner" },
    skills: [
      {
        description: "A name keeps a value",
        example: "A price",
        hard: false,
        name: "Variables",
        topic: "Variables",
        useCase: "A shop's prices",
      },
    ],
    title,
  };
}

/** The runs that settle what's written, which start once a lesson opened. `rest` is what it still has made by then. */
async function settleStarted(rest?: (holdId: string) => Promise<void>): Promise<void> {
  const settling = getStartMock().mock.calls.flatMap(([workflow, args]) =>
    workflow === settleLessonWorkflow ? (args as Parameters<typeof settleLessonWorkflow>) : [],
  );

  for (const input of settling) {
    // oxlint-disable-next-line no-await-in-loop -- One run after the other.
    await rest?.(input.holdId);
    // oxlint-disable-next-line no-await-in-loop -- The same.
    await settleLessonWorkflow(input);
  }
}

describe(lessonContentWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generateLessonSpec).mockResolvedValue({ ...taskResult(recordedSpec), trace: [] });
    vi.mocked(judgePicture).mockResolvedValue(true);
    vi.mocked(writeLessonDraft).mockResolvedValue(taskResult(recordedDraft));

    vi.mocked(checkLessonQuality).mockResolvedValue(
      taskResult({ issues: [] }, { model: "anthropic/claude-opus-5.6" }),
    );
  });

  it.each(["payment", "pictures", "completion"] as const)(
    "releases its lesson claim and tells whoever waits when the %s step throws",
    async (stage) => {
      const lesson = await outlinedLesson();
      const failure = new Error("Exhausted step retries");

      const spies = {
        completion: () => vi.spyOn(finishing, "completeLessonContentStep"),
        payment: () => vi.spyOn(holds, "holdLessonWritingStep"),
        pictures: () => vi.spyOn(pictures, "markAndDraw"),
      };

      const spy = spies[stage]().mockRejectedValue(failure);

      try {
        await expect(lessonContentWorkflow({ lessonId: lesson.id })).rejects.toThrow(failure);

        await expect(
          db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
        ).resolves.toMatchObject({ contentStatus: "failed" });

        expect(getStreamedEvents().at(-1)).toMatchObject({
          entityId: lesson.id,
          status: "error",
          step: "workflowError",
        });
      } finally {
        spy.mockRestore();
      }
    },
  );

  it.each([
    { made: "drawing", which: "whose drawing can't be made" },
    { made: "tool", which: "practiced on a tool" },
  ] as const)("writes a lesson $which from its one brief", async ({ made }) => {
    const lesson = await recordedLessonFixture();

    vi.mocked(briefLesson).mockResolvedValueOnce({
      ...taskResult({ lessons: [briefedIdea(lesson.title)], made }),
      systemPrompt: "",
      userPrompt: "",
    });

    const answered = { systemPrompt: "", text: "", usage: taskResult(null).usage, userPrompt: "" };
    const { provenance } = taskResult(null);

    // No other model answers in a test, so no drawing comes out.
    vi.mocked(writeToolLesson).mockResolvedValueOnce({
      ...answered,
      provenance,
      written: toolLesson(),
    });

    vi.mocked(readToolLesson).mockResolvedValueOnce({ provenance, words: [] });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    const saved = await db.query.lessons
      .findFirst({ where: { id: lesson.id }, with: { steps: { orderBy: { position: "asc" } } } })
      .then(foundRow);

    expect(saved.contentStatus).toBe("completed");

    expect(saved.steps.map(({ kind }) => kind)).toStrictEqual([
      "hook",
      "explanation",
      "explanation",
      "activity",
      "activity",
      "check",
    ]);

    expect(briefLesson).toHaveBeenCalledOnce();
    expect(generateLessonSpec).not.toHaveBeenCalled();
  });

  it.each([
    { taughtAfter: 1, which: "is put right once, and counts as teaching it" },
    { taughtAfter: Infinity, which: "is published and never counts as teaching it" },
  ])(
    "a school's lesson that leaves out a part of its curriculum $which",
    async ({ taughtAfter }) => {
      const lesson = await recordedLessonFixture();
      const part = { asks: "guardar um valor", code: "EF06CO01", example: null };

      const curriculum = {
        items: [{ code: part.code, examples: null, explanation: null, text: "Guardar um valor." }],
        parts: [part],
      };

      const { provenance } = taskResult(null);

      vi.mocked(briefLesson).mockResolvedValueOnce({
        ...taskResult({ lessons: [briefedIdea(lesson.title)], made: "tool" as const }),
        systemPrompt: "",
        userPrompt: "",
      });

      const answered = {
        provenance,
        systemPrompt: "",
        text: "",
        usage: taskResult(null).usage,
        userPrompt: "",
      };

      vi.mocked(writeToolLesson).mockResolvedValue({ ...answered, written: toolLesson() });
      vi.mocked(readToolLesson).mockResolvedValue({ provenance, words: [] });

      vi.mocked(repairToolLesson).mockResolvedValueOnce({
        changes: [{ path: "title", value: "Put right" }],
        provenance,
      });

      let readings = 0;

      vi.mocked(judgeTaughtParts).mockImplementation(async () => {
        readings += 1;

        return {
          ...taskResult({
            parts: [
              {
                done: "",
                fix: "Ask for it on a try.",
                here: "",
                isTaught: readings > taughtAfter,
                part: 1,
                shown: "",
              },
            ],
          }),
          systemPrompt: "",
          userPrompt: "",
        };
      });

      const isTaught = taughtAfter === 1;

      await expect(
        lessonContentWorkflow({ curriculum, lessonId: lesson.id }),
      ).resolves.toMatchObject({ status: "ready" });

      expect(repairToolLesson).toHaveBeenCalledWith(
        expect.objectContaining({
          problems: expect.arrayContaining([expect.stringContaining("Ask for it on a try.")]),
        }),
      );

      const saved = await db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow);

      expect(saved.spec).toMatchObject({
        curriculum: { ...curriculum, verdicts: [{ isTaught, part: 0 }] },
      });
    },
  );

  it("puts a company's lesson on its hold, and a rewrite nobody asked for on nobody's", async () => {
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    const { organizationId } = await payingCompany();

    const lesson = await outlinedLesson({ organizationId });

    const { goal, user } = await companyLearner({ lessonIds: [lesson.id], organizationId });
    const analytics = { distinctId: user.id, goalId: goal.id };

    await expect(lessonContentWorkflow({ analytics, lessonId: lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    await settleStarted();

    expect(briefLesson).not.toHaveBeenCalled();

    const hold = foundRow(await db.query.brandHolds.findFirst({ where: { organizationId } }));
    const held = expect.objectContaining({ holdId: hold.id });

    const calls = [
      ...vi.mocked(generateLessonSpec).mock.calls,
      ...vi.mocked(judgePicture).mock.calls,
      ...vi.mocked(writeLessonDraft).mock.calls,
      ...vi.mocked(checkLessonQuality).mock.calls,
    ];

    expect(calls.map(([{ analytics: sent }]) => sent?.holdId)).toStrictEqual(
      calls.map(() => hold.id),
    );

    expect(getStartMock()).toHaveBeenCalledWith(lessonMarksWorkflow, [
      expect.objectContaining({ analytics: held }),
    ]);

    expect(getStartMock()).toHaveBeenCalledWith(lessonImagesWorkflow, [
      expect.objectContaining({ analytics: held }),
    ]);

    // It's settled once its review ended, which is nearly a quarter of what a lesson costs.
    const started = getStartMock().mock;
    const review = started.calls.findIndex(([workflow]) => workflow === lessonCheckWorkflow);
    const { runId } = await foundRow(started.results[review]).value;

    expect(getStartMock()).toHaveBeenCalledWith(settleLessonWorkflow, [
      { holdId: hold.id, runIds: [runId] },
    ]);

    expect(hold).toMatchObject({ lessonId: lesson.id, settledAt: expect.any(Date) });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(eq(tables.lessons.id, lesson.id));

    vi.mocked(generateLessonSpec).mockClear();
    vi.mocked(writeLessonDraft).mockClear();
    await lessonContentWorkflow({ lessonId: lesson.id });

    expect(
      vi.mocked(writeLessonDraft).mock.calls.flatMap(([input]) => input.analytics?.holdId ?? []),
    ).toStrictEqual([]);
  });

  it("costs a company of Teams one good lesson, whatever failed before it or after it opened", async () => {
    const [{ organizationId }, lesson] = await Promise.all([payingTeam(), outlinedLesson()]);

    const write = async () => {
      const held = await db.transaction((tx) =>
        holdForCompany(tx, { id: randomUUID(), organizationId, what: "newLesson" }),
      );

      const holdId = held.status === "held" ? held.holdId : null;
      return lessonContentWorkflow({ lessonId: lesson.id, payer: { holdId } });
    };

    vi.mocked(generateLessonSpec).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 100_000);
      return { ...taskResult(recordedSpec), trace: [] };
    });

    vi.mocked(writeLessonDraft).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 200_000);
      return taskResult(recordedDraft);
    });

    vi.mocked(writeLessonDraft).mockImplementationOnce(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 150_000);
      throw new Error("Provider unavailable");
    });

    await expect(write()).rejects.toThrow("Provider unavailable");
    await expect(readPaid(organizationId)).resolves.toStrictEqual({ lines: [], reserved: 0 });

    const told = vi.spyOn(progress, "lessonProgressStep").mockImplementation(async ({ step }) => {
      if (step === "lessonReady") {
        throw new Error("Stream closed");
      }
    });

    try {
      await expect(write()).rejects.toThrow("Stream closed");
    } finally {
      told.mockRestore();
    }

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });

    // It's open, and its review isn't in yet.
    await expect(readPaid(organizationId)).resolves.toStrictEqual({
      lines: [],
      reserved: 1_200_000,
    });

    // What the first run planned is kept, so only what the good one wrote and had reviewed is paid, once.
    await settleStarted((holdId) => spendOn(holdId, 30_000));
    await settleStarted((holdId) => spendOn(holdId, 10_000));

    await expect(readPaid(organizationId)).resolves.toStrictEqual({
      lines: [230_000],
      reserved: 0,
    });
  });

  it("carries the hold of whoever asked, and never looks for another payer", async () => {
    const { organizationId } = await payingCompany();
    const [paid, ours] = await Promise.all([outlinedLesson(), outlinedLesson()]);
    const { goal, user } = await companyLearner({ lessonIds: [ours.id], organizationId });
    const holdId = randomUUID();

    await lessonContentWorkflow({ lessonId: paid.id, payer: { holdId } });

    const written = vi
      .mocked(writeLessonDraft)
      .mock.calls.map(([input]) => input.analytics?.holdId);

    expect(new Set(written)).toStrictEqual(new Set([holdId]));

    vi.mocked(writeLessonDraft).mockClear();

    await lessonContentWorkflow({
      analytics: { distinctId: user.id, goalId: goal.id },
      lessonId: ours.id,
      payer: { holdId: null },
    });

    expect(vi.mocked(writeLessonDraft)).not.toHaveBeenCalledTimes(0);

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it.each(["done", "paused", "deleted"] as const)(
    "does not claim or generate a lesson made obsolete by %s before the run starts",
    async (change) => {
      const { goal, item, lesson } = await plannedLesson();

      const planManifest = await createPlanGenerationManifest({
        goalId: goal.id,
        lessonIds: [lesson.id],
      });

      const pick = { goalId: goal.id, lessonIds: [lesson.id], manifest: planManifest };

      await expect(admitPlanLessons(pick)).resolves.toStrictEqual([lesson.id]);

      const before = foundRow(await db.query.lessons.findFirst({ where: { id: lesson.id } }));

      if (change === "paused") {
        await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, goal.id));
      } else if (change === "deleted") {
        await db.delete(tables.goals).where(eq(tables.goals.id, goal.id));
      } else {
        await db
          .update(tables.planItems)
          .set({ status: change })
          .where(eq(tables.planItems.id, item.id));
      }

      await expect(
        lessonContentWorkflow({
          analytics: { goalId: goal.id },
          lessonId: lesson.id,
          planGoalId: goal.id,
          planManifest,
        }),
      ).resolves.toStrictEqual({ lessonId: lesson.id, status: "missing" });

      expect(generateLessonSpec).not.toHaveBeenCalled();
      expect(writeLessonDraft).not.toHaveBeenCalled();
      expect(createHook).not.toHaveBeenCalled();
      expect(start).not.toHaveBeenCalled();
      expect(getStreamedEvents()).toStrictEqual([]);

      await expect(
        db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      ).resolves.toStrictEqual(before);
    },
  );

  it("writes an on-demand Library lesson outside the active goal used for cost attribution", async () => {
    const { goal } = await plannedLesson();
    const lesson = await outlinedLesson();

    await expect(
      admitPlanLessons({
        goalId: goal.id,
        lessonIds: [lesson.id],
        manifest: await createPlanGenerationManifest({ goalId: goal.id, lessonIds: [lesson.id] }),
      }),
    ).resolves.toStrictEqual([]);

    await expect(
      lessonContentWorkflow({
        analytics: { distinctId: goal.userId, goalId: goal.id },
        lessonId: lesson.id,
      }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(generateLessonSpec).toHaveBeenCalledOnce();
    expect(writeLessonDraft).toHaveBeenCalledOnce();
  });

  it("writes a lesson its goal still has to do when the queued run starts", async () => {
    const { goal, lesson } = await plannedLesson();

    const planManifest = await createPlanGenerationManifest({
      goalId: goal.id,
      lessonIds: [lesson.id],
    });

    await expect(
      lessonContentWorkflow({
        analytics: { goalId: goal.id },
        lessonId: lesson.id,
        planGoalId: goal.id,
        planManifest,
      }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(generateLessonSpec).toHaveBeenCalledOnce();
    expect(writeLessonDraft).toHaveBeenCalledOnce();
  });

  it.each(["written", "failed"] as const)(
    "asks for the covers its plan's lessons owe once its writing ends %s, since planning it can split it",
    async (end) => {
      const { goal, lesson } = await plannedLesson();

      if (end === "failed") {
        vi.mocked(writeLessonDraft).mockRejectedValue(new Error("No draft"));
      }

      await lessonContentWorkflow({
        analytics: { goalId: goal.id },
        lessonId: lesson.id,
        planGoalId: goal.id,
        planManifest: await createPlanGenerationManifest({
          goalId: goal.id,
          lessonIds: [lesson.id],
        }),
      }).catch(() => null);

      expect(generateLessonSpec).toHaveBeenCalledOnce();

      expect(start).toHaveBeenCalledWith(goalCoversWorkflow, [
        expect.objectContaining({ goalId: goal.id }),
      ]);
    },
  );

  it.each(["plan", "draft"] as const)(
    "writes a guest's own lesson when they make an account during its %s",
    async (moment) => {
      const [guest, account] = await Promise.all([userFixture(), userFixture()]);
      await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));

      const lesson = await outlinedLesson({
        identityKey: scopeIdentityKey({ key: crypto.randomUUID(), ownerId: guest.id }),
        ownerId: guest.id,
        visibility: "private",
      });

      const makeAccount = () =>
        linkGuestAccount({ account: { id: account.id }, guestUserId: guest.id });

      if (moment === "plan") {
        vi.mocked(generateLessonSpec).mockImplementation(async () => {
          await makeAccount();
          return { ...taskResult(recordedSpec), trace: [] };
        });
      } else {
        vi.mocked(writeLessonDraft).mockImplementation(async () => {
          await makeAccount();
          return taskResult(recordedDraft);
        });
      }

      await expect(
        lessonContentWorkflow({ analytics: { distinctId: guest.id }, lessonId: lesson.id }),
      ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

      await expect(
        db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      ).resolves.toMatchObject({ contentStatus: "completed", ownerId: account.id });
    },
  );

  it("plans and writes a lesson, streams its progress and starts its pictures and model checks in the background", async () => {
    const lesson = await outlinedLesson();
    const distinctId = randomUUID();

    await expect(
      lessonContentWorkflow({ analytics: { distinctId }, forExam: true, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    const stored = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lesson.id },
        with: { skills: true, steps: true },
      }),
    );

    expect(stored).toMatchObject({
      canDo: recordedSpec.lessons[0]?.canDo,
      contentStatus: "completed",
      specStatus: "completed",
    });

    expect(stored.steps).toHaveLength(recordedDraft.screens.length);

    const [link] = stored.skills;

    const questions = stored.steps.filter(
      (step) => step.kind === "check" || step.kind === "typedAnswer",
    );

    expect(link).toBeDefined();
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.map((step) => step.skillId)).toStrictEqual(questions.map(() => link?.skillId));

    expect(
      getStreamedEvents().map((event) => `${String(event.step)}:${String(event.status)}`),
    ).toStrictEqual([
      "planLesson:started",
      "planLesson:completed",
      "writeLesson:started",
      "writeLesson:completed",
      "markLesson:started",
      "drawPictures:started",
      "markLesson:completed",
      "drawPictures:completed",
      "lessonReady:completed",
    ]);

    expect(start).toHaveBeenCalledWith(lessonImagesWorkflow, [
      { analytics: { contentScope: "shared", distinctId }, lessonId: lesson.id },
    ]);

    expect(start).toHaveBeenCalledWith(lessonMarksWorkflow, [
      { analytics: { distinctId }, lessonId: lesson.id },
    ]);

    expect(checkLessonQuality).not.toHaveBeenCalled();

    expect(start).toHaveBeenCalledWith(lessonCheckWorkflow, [
      {
        analytics: { distinctId },
        forExam: true,
        lessonId: lesson.id,
        plan: expect.objectContaining({ lesson: recordedDraft, review: true, version: 1 }),
      },
    ]);
  });

  it("judges each planned picture once, the scene's included, saving the spec without decorative ones", async () => {
    const lesson = await outlinedLesson();
    const planned = recordedSpec.lessons[0]?.screens ?? [];

    const decorative = planned.findIndex(
      (screen) => screen.kind === "explanation" && screen.visual,
    );

    vi.mocked(judgePicture).mockImplementation(
      async ({ picture }) => picture !== planned[decorative]?.visual,
    );

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(fixLessonDraft).not.toHaveBeenCalled();

    const [stored, decorativeStep] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.steps
        .findFirst({ where: { lessonId: lesson.id, position: decorative } })
        .then(foundRow),
    ]);

    expect(decorativeStep.content).not.toHaveProperty("image");

    const visuals = (stored.spec as RecordedSpec["lessons"][number]).screens.map(
      (screen) => screen.visual,
    );

    const judged = planned.filter((screen) => screen.visual);

    expect(judgePicture).toHaveBeenCalledTimes(judged.length);

    expect(judgePicture).toHaveBeenCalledWith(
      expect.objectContaining({ picture: planned[0]?.visual, previousPicture: null }),
    );

    expect(visuals).toStrictEqual(
      planned.map((screen, index) => (index === decorative ? null : screen.visual)),
    );

    expect(judgePicture).toHaveBeenCalledWith(
      expect.objectContaining({ picture: planned[1]?.visual, previousPicture: planned[0]?.visual }),
    );
  });

  it("fails the lesson without saving its spec when the picture judge can't answer", async () => {
    const lesson = await outlinedLesson();
    vi.mocked(judgePicture).mockRejectedValue(new Error("Gateway unavailable"));

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).rejects.toThrow(
      "Gateway unavailable",
    );

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ specStatus: "failed" });

    expect(generateLessonSpec).toHaveBeenCalledOnce();
    expect(writeLessonDraft).not.toHaveBeenCalled();
  });

  it("reports the spec ready when its save step runs again after saving, without saving again", async () => {
    const lesson = await outlinedLesson();
    await lessonContentWorkflow({ lessonId: lesson.id });
    const saved = foundRow(await db.query.lessons.findFirst({ where: { id: lesson.id } }));

    await expect(
      saveLessonSpecStep({
        judged: [],
        planned: {
          analytics: { contentScope: "shared", traceId: "test-run-id" },
          homeChapterId: lesson.homeChapterId,
          lessonId: lesson.id,
          pictures: [],
          provenance: { generatedAt: "", model: "", promptVersion: "", runId: "" },
          scope: {
            generalGoal: null,
            language: "en",
            ownerId: null,
            targetLanguage: null,
            teamId: null,
          },
          specs: [],
          workflowRunId: "test-run-id",
        },
      }),
    ).resolves.toStrictEqual({ tags: [], value: "ready" });

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toStrictEqual(saved);
  });

  it("plans a skill's quick lesson as a quick one, on its own, and writes it like any lesson", async () => {
    const [chapter, skill] = await Promise.all([
      screensChapterFixture({ title: "Biomoléculas" }),
      skillFixture({ name: "Relacionar estrutura proteica e função" }),
    ]);

    const sibling = await libraryLessonFixture({ homeChapterId: chapter.id });

    await Promise.all([
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: sibling.id }),
    ]);

    const quickLessons = await ensureQuickLessons({ skillIds: [skill.id] });
    const lessonId = quickLessons.get(skill.id)?.lessonId ?? "";

    await expect(lessonContentWorkflow({ lessonId })).resolves.toStrictEqual({
      lessonId,
      status: "ready",
    });

    expect(generateLessonSpec).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        chapterLessons: [],
        quick: true,
        skills: ["Relacionar estrutura proteica e função"],
      }),
    );

    const stored = foundRow(
      await db.query.lessons.findFirst({
        where: { id: lessonId },
        with: { chapters: true, steps: true },
      }),
    );

    expect(stored).toMatchObject({ chapters: [], contentStatus: "completed" });
    expect(stored.steps).toHaveLength(recordedDraft.screens.length);
  });

  it("reports the lesson published when its write step runs again after publishing it, without writing it again", async () => {
    const lesson = await outlinedLesson();
    await lessonContentWorkflow({ lessonId: lesson.id });
    vi.mocked(writeLessonDraft).mockClear();

    await expect(
      writeLessonContentStep({ lessonId: lesson.id, workflowRunId: "test-run-id" }),
    ).resolves.toStrictEqual({
      check: null,
      imageScope: "shared",
      isLanguage: false,
      status: "published",
    });

    expect(writeLessonDraft).not.toHaveBeenCalled();
  });

  it("plans and writes a lesson a learner reaches soon at the standard tier, and one for a later day at the flex tier", async () => {
    const [soon, later] = await Promise.all([outlinedLesson(), outlinedLesson()]);

    await lessonContentWorkflow({ lessonId: soon.id });
    await lessonContentWorkflow({ lessonId: later.id, wait: "later" });

    expect(
      vi.mocked(generateLessonSpec).mock.calls.map(([params]) => params.serviceTier),
    ).toStrictEqual([undefined, "flex"]);

    expect(
      vi.mocked(writeLessonDraft).mock.calls.map(([params]) => params.serviceTier),
    ).toStrictEqual([undefined, "flex"]);
  });

  it("plans and writes every lesson a learner waits on at the priority tier", async () => {
    const [anyTopic, exam] = await Promise.all([outlinedLesson(), outlinedLesson()]);

    await lessonContentWorkflow({ lessonId: anyTopic.id, wait: "learner" });
    await lessonContentWorkflow({ forExam: true, lessonId: exam.id, wait: "learner" });

    expect(
      vi.mocked(generateLessonSpec).mock.calls.map(([params]) => params.serviceTier),
    ).toStrictEqual(["priority", "priority"]);

    expect(
      vi.mocked(writeLessonDraft).mock.calls.map(([params]) => params.serviceTier),
    ).toStrictEqual(["priority", "priority"]);
  });

  it("leaves a lesson another run holds to that run, without writing to a stream nobody follows", async () => {
    const lesson = await outlinedLesson();

    mockHookConflict({ returnValue: new Promise(() => {}), runId: "learner-run" });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "busy",
    });

    expect(generateLessonSpec).not.toHaveBeenCalled();
    expect(getStreamedEvents()).toStrictEqual([]);
  });

  it("answers at once for a lesson already written", async () => {
    const lesson = await outlinedLesson({ contentStatus: "completed" });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "ready",
    });

    expect(writeLessonDraft).not.toHaveBeenCalled();
  });

  it("takes over a lesson whose claim a stopped run left, reusing the spec already written", async () => {
    const lesson = await outlinedLesson({
      contentRunId: "stopped-run",
      contentStatus: "running",
      spec: recordedSpec.lessons[0],
      specStatus: "completed",
    });

    runOwner({ active: false });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(generateLessonSpec).not.toHaveBeenCalled();
    expect(writeLessonDraft).toHaveBeenCalledOnce();
  });

  it("waits for a live run outside the lesson's hook, such as an explanation saving it", async () => {
    const lesson = await outlinedLesson({ contentRunId: "other-run", contentStatus: "running" });
    runOwner({ active: true });

    vi.mocked(sleep).mockImplementation(async () => {
      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, lesson.id));
    });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "ready",
    });

    expect(writeLessonDraft).not.toHaveBeenCalled();
  });

  it("waits for a live run planning the lesson's spec, then writes the lesson from that spec", async () => {
    const lesson = await outlinedLesson({ specRunId: "other-run", specStatus: "running" });
    runOwner({ active: true });

    vi.mocked(sleep).mockImplementation(async () => {
      await db
        .update(tables.lessons)
        .set({ spec: recordedSpec.lessons[0], specStatus: "completed" })
        .where(eq(tables.lessons.id, lesson.id));
    });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "ready",
    });

    expect(generateLessonSpec).not.toHaveBeenCalled();
    expect(writeLessonDraft).toHaveBeenCalledOnce();
  });

  it("frees the lesson for the next run when writing fails, and counts the failure", async () => {
    const lesson = await outlinedLesson();
    vi.mocked(writeLessonDraft).mockRejectedValue(new Error("Provider unavailable"));

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).rejects.toThrow(
      "Provider unavailable",
    );

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed", specStatus: "completed" });

    expect(trackSystemEvent).toHaveBeenCalledExactlyOnceWith({
      name: "Generation Failed",
      properties: { content_kind: "lesson", model: null, task: "lesson-content" },
    });

    expect(getStreamedEvents().at(-1)).toMatchObject({
      reason: "aiGenerationFailed",
      status: "error",
      step: "workflowError",
    });
  });

  it("reports marks and pictures as their runs end, without waiting on a timer", async () => {
    const lesson = await outlinedLesson();
    const states: (string | undefined)[] = [];
    const runs = new Map<string, string>();

    const readState = async () => {
      const state = await getLessonGenerationState(lesson.id);
      states.push(state?.status);
    };

    const ends = new Map<string, () => void>();

    getStartMock().mockImplementation(async (workflow) => {
      const runId = workflow === lessonMarksWorkflow ? "marks-run" : "pictures-run";
      runs.set(runId, "running");

      const returnValue = new Promise<null>((resolve) => {
        ends.set(runId, () => {
          runs.set(runId, "completed");
          resolve(null);
        });
      });

      return { returnValue, runId } as never;
    });

    vi.mocked(getRun).mockImplementation(
      (runId) =>
        ({
          exists: Promise.resolve(true),
          status: Promise.resolve(runs.get(runId) ?? "completed"),
        }) as never,
    );

    // The picture wait's deadline never comes: only the runs' ends move the lesson on.
    vi.mocked(sleep).mockImplementation(() => new Promise(() => {}));

    const written = lessonContentWorkflow({ lessonId: lesson.id });

    await vi.waitFor(
      () => {
        expect(ends.size).toBe(2);
      },
      { timeout: 10_000 },
    );

    await readState();
    ends.get("marks-run")?.();

    await vi.waitFor(() => {
      expect(getStreamedEvents().map((event) => event.step)).toContain("markLesson");
    });

    await readState();
    ends.get("pictures-run")?.();

    await expect(written).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(states).toStrictEqual(["generating", "generating"]);
    expect(sleep).toHaveBeenCalledExactlyOnceWith(expect.any(Date));

    expect(
      getStreamedEvents().map((event) => `${String(event.step)}:${String(event.status)}`),
    ).toStrictEqual([
      "planLesson:started",
      "planLesson:completed",
      "writeLesson:started",
      "writeLesson:completed",
      "markLesson:started",
      "drawPictures:started",
      "markLesson:completed",
      "drawPictures:completed",
      "lessonReady:completed",
    ]);

    await expect(getLessonGenerationState(lesson.id)).resolves.toStrictEqual({ status: "ready" });
  });

  it("opens the lesson with what it has five minutes after its text, however long starting and checking take", async () => {
    const lesson = await outlinedLesson();
    vi.useFakeTimers({ toFake: ["Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    vi.mocked(getRun).mockImplementation(
      () => ({ exists: Promise.resolve(true), status: Promise.resolve("running") }) as never,
    );

    let savedAt: number | null = null;

    getStartMock().mockImplementation(async () => {
      savedAt ??= Date.now();
      vi.setSystemTime(Date.now() + 60_000);
      return { returnValue: new Promise(() => {}), runId: "started-run" } as never;
    });

    let wokeAt = 0;

    vi.mocked(sleep).mockImplementation(async (until: unknown) => {
      wokeAt = until instanceof Date ? until.getTime() : Date.now();
      vi.setSystemTime(wokeAt);
    });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "ready",
    });

    expect(wokeAt - (savedAt ?? wokeAt)).toBeLessThanOrEqual(5 * 60_000);

    expect(
      getStreamedEvents()
        .slice(-5)
        .map((event) => `${String(event.step)}:${String(event.status)}`),
    ).toStrictEqual([
      "markLesson:started",
      "drawPictures:started",
      "markLesson:completed",
      "drawPictures:completed",
      "lessonReady:completed",
    ]);

    await expect(getLessonGenerationState(lesson.id)).resolves.toStrictEqual({ status: "ready" });
  });

  it("gives a lesson made for one learner its pictures, counted as theirs", async () => {
    const user = await userFixture();
    const lesson = await outlinedLesson({ ownerId: user.id, visibility: "private" });

    await expect(
      lessonContentWorkflow({ analytics: { distinctId: user.id }, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(start).toHaveBeenCalledWith(lessonImagesWorkflow, [
      { analytics: { contentScope: "personal", distinctId: user.id }, lessonId: lesson.id },
    ]);

    expect(vi.mocked(generateLessonSpec).mock.calls[0]?.[0]).toMatchObject({
      fallbackModels: ["anthropic/claude-opus-5.6"],
      model: "openai/gpt-6.1-terra",
    });

    expect(vi.mocked(writeLessonDraft).mock.calls[0]?.[0].model).toBe("openai/gpt-6.1-terra");
    expect(start).not.toHaveBeenCalledWith(lessonCheckWorkflow, expect.anything());
  });

  it("draws no pictures and tags nothing for a guest's own lesson", async () => {
    const guest = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));
    const lesson = await outlinedLesson({ ownerId: guest.id, visibility: "private" });

    await expect(
      lessonContentWorkflow({ analytics: { distinctId: guest.id }, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(start).not.toHaveBeenCalledWith(lessonImagesWorkflow, expect.anything());
    expect(start).not.toHaveBeenCalledWith(lessonMarksWorkflow, expect.anything());
  });

  it("frees both of the lesson's claims when planning it fails", async () => {
    const lesson = await outlinedLesson();
    vi.mocked(generateLessonSpec).mockRejectedValue(new Error("Provider unavailable"));

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).rejects.toThrow(
      "Provider unavailable",
    );

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed", specStatus: "failed" });

    expect(writeLessonDraft).not.toHaveBeenCalled();

    expect(trackSystemEvent).toHaveBeenCalledExactlyOnceWith({
      name: "Generation Failed",
      properties: { content_kind: "lesson", model: null, task: "lesson-content" },
    });
  });

  it("reports a lesson that no longer exists", async () => {
    const lessonId = randomUUID();

    await expect(lessonContentWorkflow({ lessonId })).resolves.toStrictEqual({
      lessonId,
      status: "missing",
    });

    expect(getStreamedEvents()).toStrictEqual([
      {
        entityId: lessonId,
        reason: "contentValidationFailed",
        status: "error",
        step: "workflowError",
      },
    ]);
  });
});
