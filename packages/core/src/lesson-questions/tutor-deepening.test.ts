import { randomUUID } from "node:crypto";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { nameTopicSkills } from "@zoonk/ai/tasks/plans/topic-skill-names";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { normalizeString } from "@zoonk/utils/string";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadLessonSpecInputs } from "../library/curriculum/lesson-spec-inputs";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { getGoalPath } from "../plans/get-goal-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { parsePlanSettings } from "../plans/path/plan-state";
import { prepareDeepeningLesson } from "../plans/prepare-deepening-lesson";
import { planRequest } from "./_test-utils/plan-request";
import { proposeTutorPlanChange } from "./propose-tutor-plan-change";

const NOW = new Date("2026-11-28T12:00:00Z");
const DEVELOPMENT = "Desenvolvimento de sistemas";
const LAW = "Direito público";
const OTHER = "Administração pública";
const TITLE = "Pilhas e filas";
const ASK = "Adiciona mais aulas sobre esse tema no meu plano.";
const REFINE = "Tira de outras áreas que não são desenvolvimento de sistemas.";

function mockPlanWords(
  operations: Awaited<ReturnType<typeof interpretPlanEdit>>["data"]["operations"],
) {
  vi.mocked(interpretPlanEdit).mockResolvedValueOnce(
    taskResult({ leftOut: [], operations, summary: TITLE, understood: true }),
  );
}

function mockDeepening(payFrom?: string[]) {
  mockPlanWords([{ kind: "deepenTopic", objective: null, payFrom, revise: payFrom !== undefined }]);
}

async function asking({
  goalId,
  request,
  requests,
  threadId,
}: {
  goalId: string;
  request: string;
  requests: Parameters<typeof planRequest>[0][];
  threadId: string;
}) {
  const question = foundRow(
    await db
      .insert(tables.lessonQuestions)
      .values({
        contextKind: "lesson",
        contextSnapshot: {},
        generationRevision: 1,
        goalId,
        question: request,
        requestFingerprint: randomUUID(),
        requestId: randomUUID(),
        status: "running",
        threadId,
      })
      .returning(),
  );

  return {
    questionId: question.id,
    requests: requests.map((entry) => planRequest(entry)),
    revision: 1,
  };
}

async function extraLesson({
  skillId,
  title,
  userId,
}: {
  skillId: string;
  title: string;
  userId: string;
}) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    language: "en",
    ownerId: userId,
    title,
    visibility: "private",
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId }),
    libraryStepFixture({ lessonId: lesson.id }),
  ]);

  return lesson;
}

async function setup({ finished = true } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: [
      { area: DEVELOPMENT, lessons: 5, weight: 5 },
      { area: DEVELOPMENT, lessons: 5, weight: 5 },
      { area: LAW, lessons: 12, weight: 2 },
      { area: OTHER, lessons: 10, weight: 2 },
    ],
  });

  const [anchor] = library.lessons;
  const [skill] = library.graph.skills;

  if (!anchor || !skill) {
    throw new Error("The fixture needs a development lesson");
  }

  const { goal, plan } = await unplannedGoalFixture({
    kind: "exam",
    settings: { focusAreas: [DEVELOPMENT], startDate: "2026-11-28" },
    targetDate: new Date("2026-12-11"),
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    db
      .update(tables.lessons)
      .set({
        contentStatus: "completed",
        normalizedTitle: normalizeString(TITLE),
        ownerId: user.id,
        title: TITLE,
        visibility: "private",
      })
      .where(eq(tables.lessons.id, anchor.id)),
    libraryStepFixture({
      content: { text: "Worked examples", title: "Operações com pilhas" },
      lessonId: anchor.id,
      skillId: skill.skillId,
    }),
  ]);

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  if (finished) {
    await db
      .update(tables.planItems)
      .set({ completedAt: NOW, status: "done" })
      .where(matching.planItems({ lessonId: anchor.id, planId: plan.id }));
  }

  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ kind: "lesson", libraryLessonId: anchor.id, userId: user.id })
      .returning(),
  );

  mockSession(user.id);

  return { anchor, goal, library, plan, skill, thread, user };
}

describe("deepening the topic in a lesson thread", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("replaces only the same thread's card and keeps its exam area's lessons", async () => {
    const { goal, library, plan, skill, thread, user } = await setup();

    const [relatedSkill, unrelatedSkill] = await Promise.all([
      skillFixture({ name: `${skill.name} avançado` }),
      skillFixture({ name: `${skill.name.split(" ")[0]} direito financeiro` }),
    ]);

    const [, right] = await Promise.all([
      extraLesson({ skillId: skill.skillId, title: "Árvores binárias", userId: user.id }),
      extraLesson({
        skillId: relatedSkill.id,
        title: "Aplicações de pilhas e filas",
        userId: user.id,
      }),
      extraLesson({
        skillId: unrelatedSkill.id,
        title: "Pilhas e filas de precatórios",
        userId: user.id,
      }),
    ]);

    const readTarget = () =>
      db.query.planItems.findMany({
        columns: { lessonId: true },
        orderBy: { lessonId: "asc" },
        where: {
          lessonId: { isNotNull: true },
          planId: plan.id,
          skillId: { in: library.graph.skills.slice(0, 2).map((entry) => entry.skillId) },
          status: { ne: "skipped" },
        },
      });

    const before = await readTarget();
    mockDeepening();

    const first = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: ASK,
        requests: [{ kind: "deepenTopic", words: ASK }],
        threadId: thread.id,
      }),
    );

    assert(first.status === "proposed");

    expect(interpretPlanEdit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lesson: expect.objectContaining({ area: DEVELOPMENT, finished: true, title: TITLE }),
        request: ASK,
      }),
    );

    expect(first.change.deepen).toMatchObject({
      incoming: expect.arrayContaining([
        expect.objectContaining({ kind: "redo", title: TITLE }),
        expect.objectContaining({ kind: "ready", title: right.title }),
      ]),
      keptArea: DEVELOPMENT,
    });

    expect(first.change.operations[0]).toMatchObject({
      kind: "deepenTopic",
      lessonIds: [right.id],
    });

    await expect(readTarget()).resolves.toStrictEqual(before);

    const otherThread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId: user.id })
        .returning(),
    );

    mockPlanWords([
      { kind: "addTopics", topics: [{ area: DEVELOPMENT, description: TITLE, name: TITLE }] },
    ]);

    const otherCard = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: `Quero mais aulas sobre ${TITLE}`,
        requests: [{ kind: "deepenTopic", words: `Mais aulas sobre ${TITLE}` }],
        threadId: otherThread.id,
      }),
    );

    expect(interpretPlanEdit).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "addTopics" }),
    );

    assert(otherCard.status === "proposed");

    expect(otherCard.change.operations[0]).toMatchObject({
      kind: "deepenTopic",
      skillId: skill.skillId,
    });

    await decidePathChange({
      changeId: first.change.id,
      decision: { status: "declined", timeZone: "UTC" },
      goalId: goal.id,
    });

    mockDeepening([]);

    const revised = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: REFINE,
        requests: [{ kind: "reviseDeepening", words: REFINE }],
        threadId: thread.id,
      }),
    );

    assert(revised.status === "proposed");

    expect(interpretPlanEdit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        openProposal: expect.objectContaining({ objective: TITLE, status: "declined" }),
        request: REFINE,
      }),
    );

    expect(revised.replaced).toStrictEqual([first.change.id]);

    expect(revised.change.operations[0]).toMatchObject({ kind: "deepenTopic" });
    expect(revised.change.operations[0]).not.toHaveProperty("payFrom");

    expect(nameTopicSkills).not.toHaveBeenCalled();
    expect(revised.change.deepen?.donors).toStrictEqual([]);

    const statusOfOtherCard = () =>
      db.query.planChanges.findFirst({
        columns: { status: true },
        where: { id: otherCard.change.id },
      });

    await expect(statusOfOtherCard()).resolves.toMatchObject({ status: "proposed" });

    await expect(
      decidePathChange({
        changeId: revised.change.id,
        decision: { quote: revised.change.quote, status: "applied", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" }, status: "updated" });

    expect(revised.change.deepen?.incoming.find(({ kind }) => kind === "redo")).toStrictEqual({
      kind: "redo",
      title: TITLE,
    });

    await expect(readTarget()).resolves.toStrictEqual(expect.arrayContaining(before));
    await expect(statusOfOtherCard()).resolves.toMatchObject({ status: "replaced" });

    const stored = foundRow(
      await db.query.plans.findFirst({ columns: { settings: true }, where: { id: plan.id } }),
    );

    expect(parsePlanSettings(stored.settings).lessonRedos).toMatchObject([
      { id: revised.change.id, lessonId: expect.any(String), status: "pending" },
    ]);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { pendingRedos: [expect.objectContaining({ id: revised.change.id })] },
      status: "ready",
    });

    await expect(
      decidePathChange({
        changeId: revised.change.id,
        decision: { status: "undone", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const restored = foundRow(
      await db.query.plans.findFirst({ columns: { settings: true }, where: { id: plan.id } }),
    );

    expect(parsePlanSettings(restored.settings).lessonRedos ?? []).toStrictEqual([]);
  });

  it("reports the other requests when a matching topic takes the proposal", async () => {
    const { goal, user } = await setup();

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId: user.id })
        .returning(),
    );

    mockPlanWords([
      {
        kind: "addTopics",
        topics: [
          { area: DEVELOPMENT, description: TITLE, name: TITLE },
          { area: DEVELOPMENT, description: "Directed graphs", name: "Grafos dirigidos" },
        ],
      },
    ]);

    await expect(
      proposeTutorPlanChange(
        await asking({
          goalId: goal.id,
          request: `Aulas mais difíceis e mais aulas sobre ${TITLE} e grafos dirigidos`,
          requests: [
            { bias: "harder", kind: "setDifficultyBias" },
            { kind: "addTopics", words: `Mais aulas sobre ${TITLE} e grafos dirigidos` },
          ],
          threadId: thread.id,
        }),
      ),
    ).resolves.toMatchObject({
      change: { operations: [{ kind: "deepenTopic" }] },
      entries: [{ kind: "setDifficultyBias", result: "afterDeepening" }, { kind: "addTopics" }],
      status: "proposed",
    });

    expect(nameTopicSkills).not.toHaveBeenCalled();
  });

  it("says no card is open to change, and still proposes the rest", async () => {
    const { goal, user } = await setup();

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId: user.id })
        .returning(),
    );

    vi.mocked(interpretPlanEdit).mockClear();

    await expect(
      proposeTutorPlanChange(
        await asking({
          goalId: goal.id,
          request: `${REFINE} E deixa as aulas mais difíceis.`,
          requests: [
            { kind: "reviseDeepening", words: REFINE },
            { bias: "harder", kind: "setDifficultyBias" },
          ],
          threadId: thread.id,
        }),
      ),
    ).resolves.toMatchObject({
      change: { operations: [{ kind: "setDifficultyBias" }] },
      entries: [
        { kind: "reviseDeepening", result: "noOpenCard" },
        { kind: "setDifficultyBias", result: "included" },
      ],
      status: "proposed",
    });

    expect(interpretPlanEdit).not.toHaveBeenCalled();
  });

  it("explains when an unwritten topic is already scheduled", async () => {
    const { anchor, goal, user } = await setup({ finished: false });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(eq(tables.lessons.id, anchor.id));

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId: user.id })
        .returning(),
    );

    mockPlanWords([
      { kind: "addTopics", topics: [{ area: DEVELOPMENT, description: TITLE, name: TITLE }] },
    ]);

    await expect(
      proposeTutorPlanChange(
        await asking({
          goalId: goal.id,
          request: `Quero mais aulas sobre ${TITLE}`,
          requests: [{ kind: "addTopics", words: `Mais aulas sobre ${TITLE}` }],
          threadId: thread.id,
        }),
      ),
    ).resolves.toMatchObject({
      plannedTopic: { title: TITLE },
      reason: "alreadyIn",
      status: "unchanged",
    });
  });

  it("queues one lesson on a Library miss only after confirmation", async () => {
    const { goal, thread, user } = await setup();
    mockDeepening();

    const proposal = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: ASK,
        requests: [{ kind: "deepenTopic", words: ASK }],
        threadId: thread.id,
      }),
    );

    assert(proposal.status === "proposed");

    expect(proposal.change.deepen?.incoming).toStrictEqual([
      { kind: "redo", title: TITLE },
      { kind: "new", title: null },
    ]);

    const input = { changeId: proposal.change.id, goalId: goal.id, userId: user.id };

    await expect(prepareDeepeningLesson(input)).resolves.toBeNull();

    await expect(
      decidePathChange({
        changeId: proposal.change.id,
        decision: { quote: proposal.change.quote, status: "applied", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });

    const lessonId = await prepareDeepeningLesson(input);

    if (!lessonId) {
      throw new Error("The approved written lesson must have an ID");
    }

    await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({
      prompt: { deepening: { anchor: { title: TITLE }, objective: TITLE } },
    });

    await expect(prepareDeepeningLesson(input)).resolves.toBe(lessonId);

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId ?? "", ownerId: user.id } }),
    ).resolves.toMatchObject({
      contentStatus: "pending",
      description: TITLE,
      visibility: "private",
    });
  });

  it("keeps the anchor's pending plan lesson without offering a redo of an earlier play", async () => {
    const { anchor, goal, plan, thread, user } = await setup({ finished: false });

    await learningEventFixture({
      contentIds: { lessonId: anchor.id },
      endedAt: NOW,
      userId: user.id,
    });

    const anchorItem = () =>
      db.query.planItems
        .findFirst({ where: { lessonId: anchor.id, planId: plan.id } })
        .then(foundRow);

    await expect(anchorItem()).resolves.toMatchObject({ status: "todo" });

    mockDeepening();

    const proposal = await proposeTutorPlanChange(
      await asking({
        goalId: goal.id,
        request: ASK,
        requests: [{ kind: "deepenTopic", words: ASK }],
        threadId: thread.id,
      }),
    );

    expect(proposal).toMatchObject({
      change: { deepen: { incoming: [expect.objectContaining({ kind: "new" })] } },
      status: "proposed",
    });

    assert(proposal.status === "proposed");

    await expect(
      decidePathChange({
        changeId: proposal.change.id,
        decision: { quote: proposal.change.quote, status: "applied", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" } });

    await expect(anchorItem()).resolves.toMatchObject({ status: "todo" });

    const stored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(parsePlanSettings(stored.settings).lessonRedos ?? []).toStrictEqual([]);
  });
});
