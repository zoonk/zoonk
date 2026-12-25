import { randomUUID } from "node:crypto";
import {
  type PlannedActivityChange,
  planLessonActivities,
} from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { writeLessonActivities } from "@zoonk/ai/tasks/lesson-writer/lesson-activities";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import {
  approve,
  proposeFix,
  signInApprover,
  signInProposer,
} from "../../content-fixes/_test-utils/content-fix-steps";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { temperatureSpec, writtenTemperatureLesson } from "../quality/_test-utils/written-lessons";
import { createSourceChangeNotice } from "../sources/content-review-flags";
import { draftLessonActivities } from "./_test-utils/draft-lesson-activities";
import {
  type LessonActivitiesDraftState,
  advanceLessonActivitiesDraft,
  saveLessonActivitiesDraft,
} from "./add-lesson-activities";
import { CURRENT_STEPS } from "./lesson-versions";

/** The temperature lesson's check right after its worked example. */
const PRACTICE = 3;

type ReviewIssue = Awaited<ReturnType<typeof checkLessonQuality>>["data"]["issues"][number];

function provenance(model = "anthropic/claude-opus-5.5") {
  return {
    generatedAt: new Date().toISOString(),
    latencyMs: 1,
    model,
    promptVersion: "test-prompt",
    provider: "test",
    requestedModel: model,
    runId: randomUUID(),
    usage: {},
  };
}

/** A line that sets no `rise` makes every step's program fail. */
function runner(rise = "const rise = 5;") {
  return {
    check: { explanation: "A rise adds to the start: −3 + 5 is 2.", kind: "interaction" },
    fields: {
      example: { code: "const start = -3;\nconsole.log(start);" },
      free: "Change the rise and run it again.",
      language: "javascript",
      steps: [
        {
          answer: ["+"],
          ask: "Pick the sign.",
          code: `const start = -3;\n${rise}\nconsole.log(start ____ rise);`,
          others: [{ line: "That goes colder, to −8.", text: "-" }],
          tell: "It warms up 5 degrees by noon.",
          why: "A rise adds degrees.",
        },
        {
          answer: ['"°C"'],
          ask: "Show the unit too.",
          code: `const start = -3;\n${rise}\nconsole.log(start + rise, ____);`,
          others: [{ line: "That repeats the starting temperature.", text: "start" }],
          tell: "The number alone doesn't say what it measures.",
          why: "Quotes hold the words to show.",
        },
      ],
    },
    opening: "A small weather station shows the temperature at 6 am.",
    prompt: "Show the noon temperature.",
  };
}

function revisedSpec(template: string): LessonSpec {
  const spec = temperatureSpec();

  return {
    ...spec,
    screens: spec.screens.map((screen, index) =>
      index === PRACTICE
        ? {
            ...screen,
            activityTemplate: template,
            kind: "activity",
            visual: null,
            visualKind: "template",
          }
        : screen,
    ),
  };
}

function planResult(
  changes: PlannedActivityChange[] = [{ activityTemplate: "codeRunner", index: PRACTICE }],
) {
  return {
    data: {
      changes,
      spec: changes[0] ? revisedSpec(changes[0].activityTemplate) : temperatureSpec(),
    },
    provenance: provenance("openai/gpt-6.1-sol"),
    systemPrompt: "",
    trace: {
      action: "Run code",
      limitation: null,
      rejected: [],
      submission: "output",
      template: "codeRunner",
    },
    usage: {} as never,
    userPrompt: "",
  };
}

function mockPlan(changes?: PlannedActivityChange[]) {
  vi.mocked(planLessonActivities).mockResolvedValueOnce(planResult(changes));
}

function mockWrite(content: object, template = "codeRunner") {
  vi.mocked(writeLessonActivities).mockResolvedValueOnce({
    data: [
      { index: PRACTICE, screen: { content: JSON.stringify(content), kind: "activity", template } },
    ],
    provenance: provenance(),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function mockReview(issues: ReviewIssue[] = []) {
  vi.mocked(checkLessonQuality).mockResolvedValueOnce({
    data: { issues },
    provenance: provenance("openai/gpt-6-astra"),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function publishLesson() {
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ name: "Add a rise to a temperature below zero" });

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    spec: temperatureSpec(),
    specStatus: "completed",
  });

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  vi.mocked(writeLessonDraft).mockResolvedValueOnce({
    data: writtenTemperatureLesson(),
    provenance: provenance(),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  mockReview();
  const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

  if (result.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${result.status}`);
  }

  await completeLessonContent({ lessonId: lesson.id, workflowRunId });

  const steps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId: lesson.id, retiredAt: { isNull: true }, staged: false },
  });

  return { lesson, skill, steps };
}

describe(advanceLessonActivitiesDraft, () => {
  it("replaces only the practice screen and puts its template in the plan", async () => {
    const { lesson, skill, steps } = await publishLesson();
    mockPlan();
    mockWrite(runner());
    mockReview();

    const draft = await draftLessonActivities({ lessonId: lesson.id });

    expect(draft).toMatchObject({
      added: [{ screen: PRACTICE + 1, template: "codeRunner" }],
      dropped: [],
      findings: [],
      status: "drafted",
    });

    if (draft.status !== "drafted" || !("setScreens" in draft)) {
      throw new Error("Expected a draft");
    }

    expect(draft.setPlan?.screens[PRACTICE]).toMatchObject({
      activityTemplate: "codeRunner",
      kind: "activity",
    });

    expect(draft.setScreens.version).toBe(steps[0]?.version);

    const expected: object[] = steps.map((step) => ({ id: step.id }));

    expected[PRACTICE] = {
      content: expect.objectContaining({ template: "codeRunner" }),
      idea: expect.toBeOneOf([null, expect.any(Number)]),
      kind: "activity",
      skillId: skill.id,
    };

    expect(draft.setScreens.screens).toStrictEqual(expected);

    const reviewed = vi.mocked(checkLessonQuality).mock.lastCall?.[0];

    expect(reviewed?.lesson.screens[PRACTICE]?.kind).toBe("activity");
    expect(reviewed?.spec.screens[PRACTICE]?.activityTemplate).toBe("codeRunner");
  });

  it("never replaces a live screen that isn't a question", async () => {
    const { lesson } = await publishLesson();
    mockPlan([{ activityTemplate: "codeRunner", index: 1 }]);

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "skipped",
    });

    expect(writeLessonActivities).not.toHaveBeenCalled();
  });

  it("flags the lesson when the source of an approved activity changes", async () => {
    const { chartReader } = activityContentFixtures;

    const observations = chartReader.fields.points.map(({ x, y }) => ({
      column: null,
      id: String(x),
      printed: String(y),
      row: String(x),
      status: "value",
      value: y,
    }));

    const [{ lesson }, table] = await Promise.all([
      publishLesson(),
      dataTableFixture({ observations, unit: "ppm" }),
    ]);

    const { sourceHash, sourceId } = table;

    if (!sourceId || !sourceHash) {
      throw new Error("Expected a confirmed table");
    }

    await lessonDataTableFixture({ dataTableId: table.id, lessonId: lesson.id });
    mockPlan([{ activityTemplate: "chartReader", index: PRACTICE }]);

    mockWrite(
      {
        ...chartReader,
        data: { observations: observations.map(({ id }) => id), table: table.id },
        opening: "Nora reads her thermometer each morning.",
        prompt: "Measure each rise.",
      },
      "chartReader",
    );

    mockReview();

    const draft = await draftLessonActivities({ lessonId: lesson.id });

    if (draft.status !== "drafted" || !("setScreens" in draft)) {
      throw new Error(draft.reason);
    }

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: lesson.id, model: "Lesson", setScreens: draft.setScreens }],
      reason: draft.reason,
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.steps
        .findFirst({
          columns: {},
          where: { ...CURRENT_STEPS, kind: "activity", lessonId: lesson.id, position: PRACTICE },
          with: { sources: { columns: { contentHash: true, sourceId: true } } },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({ sources: [{ contentHash: sourceHash, sourceId }] });

    const notice = await db.transaction(async (tx) => {
      const contentHash = "updated-table-hash";
      await tx.update(tables.sources).set({ contentHash }).where(eq(tables.sources.id, sourceId));

      return createSourceChangeNotice({
        data: {
          contentHash,
          examBlueprintId: null,
          fields: [],
          generatedAt: new Date(),
          language: "en",
          message: "The data table has been revised.",
          model: "test",
          previousHash: sourceHash,
          promptVersion: "test",
          runId: randomUUID(),
          sourceId,
        },
        tx,
      });
    });

    await expect(
      db.$count(
        tables.contentReviewFlags,
        matching.contentReviewFlags({ lessonId: lesson.id, noticeId: notice.id }),
      ),
    ).resolves.toBe(1);
  });

  it("writes an activity again once when its program fails, with what failed", async () => {
    const { lesson } = await publishLesson();
    mockPlan();
    mockWrite(runner("const fall = 5;"));
    mockWrite(runner());
    mockReview();

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      added: [{ screen: PRACTICE + 1, template: "codeRunner" }],
      status: "drafted",
    });

    expect(writeLessonActivities).toHaveBeenCalledTimes(2);

    expect(vi.mocked(writeLessonActivities).mock.lastCall?.[0]).toMatchObject({
      indexes: [PRACTICE],
      model: "anthropic/claude-opus-5.5",
      problems: [
        expect.objectContaining({
          problem: expect.stringContaining("fields.steps.0"),
          screen: PRACTICE,
        }),
        expect.objectContaining({
          problem: expect.stringContaining("fields.steps.1"),
          screen: PRACTICE,
        }),
      ],
    });
  });

  it("counts the practice lost when a second program still fails and the live check stays", async () => {
    const { lesson } = await publishLesson();
    mockPlan();
    mockWrite(runner("const fall = 5;"));
    mockWrite(runner("const fall = 5;"));

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toMatchObject({
      status: "skipped",
    });

    await expect(
      db.query.lessonQualityDecisions.findMany({
        where: { lessonId: lesson.id, phase: "practiceLoss" },
      }),
    ).resolves.toMatchObject([
      {
        blocking: [
          { reason: "invalidContent", screen: PRACTICE, stage: "retrofit", template: "codeRunner" },
        ],
      },
    ]);
  });

  it("drafts a lesson once and replays the draft until the lesson changes", async () => {
    const { lesson } = await publishLesson();
    mockPlan();
    mockWrite(runner());
    mockReview();

    const drafted = await draftLessonActivities({ lessonId: lesson.id });

    expect(drafted).toMatchObject({ status: "drafted" });

    await expect(draftLessonActivities({ lessonId: lesson.id })).resolves.toStrictEqual(
      await Response.json(drafted).json(),
    );

    expect(planLessonActivities).toHaveBeenCalledOnce();
    expect(writeLessonActivities).toHaveBeenCalledOnce();
  });

  it("drops a draft whose lesson changed while it was drafted", async () => {
    const { lesson, steps } = await publishLesson();
    mockPlan();
    mockWrite(runner());
    mockReview();

    let state: LessonActivitiesDraftState = { costUsd: 0, lessonId: lesson.id, stage: "start" };

    while (state.stage !== "done") {
      // oxlint-disable-next-line no-await-in-loop -- Each stage needs the one before it.
      state = await advanceLessonActivitiesDraft({ state });

      if (state.stage === "review") {
        // oxlint-disable-next-line no-await-in-loop -- The lesson changes mid-draft, once.
        await db
          .update(tables.steps)
          .set({ content: { text: "Changed while it was drafted." } })
          .where(eq(tables.steps.id, steps[0]!.id));
      }
    }

    expect(state.outcome).toMatchObject({ status: "drafted" });

    await expect(saveLessonActivitiesDraft(state)).resolves.toMatchObject({
      reason: expect.stringContaining("changed while it was drafted"),
      status: "skipped",
    });

    await expect(
      db.$count(tables.lessonActivityDrafts, eq(tables.lessonActivityDrafts.lessonId, lesson.id)),
    ).resolves.toBe(0);
  });
});
