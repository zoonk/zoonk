import { randomUUID } from "node:crypto";
import { type Mistake, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { answerMistakePractice } from "./answer-mistake-practice";
import { finishMistakePractice } from "./finish-mistake-practice";
import { getMistakePractice } from "./get-mistake-practice";
import { listCurrentUserMistakes } from "./list-current-user-mistakes";

const RULE = {
  contrast: [{ example: "since 2020", label: "since + quando começou" }],
  rule: "Since marca o começo, for diz quanto tempo.",
  title: "since e for",
};

const SENTENCES = ["I've lived here ___ 2020.", "She's been sick ___ Monday."] as const;

/** Three mistakes missed on an earlier day, the first two sharing a rule with two new questions. */
async function setUp() {
  const { goal, lessons, user } = await languageGoalFixture();
  const lessonId = lessons[0]?.id ?? "";
  mockSession(user.id);

  const mistakes = await Promise.all(
    [1, 2, 3].map((index) =>
      mistakeFixture({
        createdAt: new Date(Date.UTC(2026, 0, index)),
        snapshot: {
          answer: "since",
          format: "check",
          question: `Question ${index}`,
          replay: {
            kind: "lesson",
            lesson: {
              language: "pt",
              lessonId,
              level: "beginner",
              step: {
                citation: null,
                content: {
                  basis: null,
                  options: [
                    { id: "for", isCorrect: true, reason: "Quanto tempo.", text: "for" },
                    { id: "since", isCorrect: false, reason: "Quando começou.", text: "since" },
                  ],
                  question: `Question ${index}`,
                },
                id: randomUUID(),
                image: null,
                imagePending: false,
                kind: "check",
                marks: null,
                position: 0,
                skillId: null,
              },
              targetLanguage: "en",
            },
          },
        },
        userId: user.id,
      }),
    ),
  );

  const [first, second, other] = mistakes as [Mistake, Mistake, Mistake];

  const pattern = foundRow(
    await db
      .insert(tables.mistakePatterns)
      .values({
        content: {
          contrast: RULE.contrast,
          drill: SENTENCES.map((sentence) => ({
            answer: "since",
            asked: false,
            feedback: "Marca o começo.",
            id: randomUUID(),
            options: ["since", "for"],
            sentence,
            translation: "",
          })),
          rule: RULE.rule,
        },
        kind: "pattern",
        language: "en",
        mistakeIds: [first.id, second.id],
        model: "test",
        promptVersion: "test",
        runId: "test",
        title: RULE.title,
        userId: user.id,
      })
      .returning(),
  );

  return { first, goal, other, pattern, second, user };
}

async function read() {
  const result = await getMistakePractice({ includeAllFormats: true, timeZone: "UTC" });

  if (result.status !== "ready") {
    throw new Error(result.status);
  }

  return result;
}

type Batch = Awaited<ReturnType<typeof read>>;

function answer(
  batch: Batch,
  { attemptId = randomUUID(), right }: { attemptId?: string; right: boolean },
) {
  const [entry] = batch.practice;
  const step = entry?.lesson?.step;

  if (!entry || step?.kind !== "check") {
    throw new Error("Expected a question to answer");
  }

  return answerMistakePractice({
    input: {
      answer: {
        kind: "check",
        optionId: step.content.options.find((option) => option.isCorrect === right)?.id ?? "",
      },
      attemptId,
      durationMs: 1000,
      run: {
        answerIds: batch.progress.flatMap(({ answerId }) => answerId ?? []),
        roundId: batch.roundId,
      },
      stepId: step.id,
      timeZone: "UTC",
    },
    mistakeId: entry.mistakeId,
  });
}

async function readNotebook() {
  const list = await listCurrentUserMistakes({ limit: 20, offset: 0, status: "open" });

  if (list.status !== "ready") {
    throw new Error(list.status);
  }

  return list;
}

describe("practicing mistakes that share a rule", () => {
  it("teaches the rule, asks its new questions once, then the mistakes that share it", async () => {
    const { first, goal, other, second } = await setUp();
    const opened = await read();

    expect(
      opened.practice.map(({ ideasFirst, lesson, mistakeId }) => ({
        asks: lesson?.step.kind === "check" ? lesson.step.content.question : null,
        ideasFirst,
        mistakeId,
      })),
    ).toStrictEqual([
      { asks: SENTENCES[0], ideasFirst: true, mistakeId: expect.any(String) },
      { asks: SENTENCES[1], ideasFirst: false, mistakeId: expect.any(String) },
      { asks: "Question 1", ideasFirst: false, mistakeId: first.id },
      { asks: "Question 2", ideasFirst: false, mistakeId: second.id },
      { asks: "Question 3", ideasFirst: false, mistakeId: other.id },
    ]);

    expect(opened.practice[0]?.drill).toMatchObject({
      kind: "reteach",
      lesson: { ideas: [RULE.rule], rule: { contrast: RULE.contrast }, title: RULE.title },
    });

    const attemptId = randomUUID();
    const right = await answer(opened, { attemptId, right: true });

    expect(right).toMatchObject({
      feedback: { fixed: false, isCorrect: true, requiresLaterDay: false },
      status: "ready",
    });

    await expect(answer(opened, { attemptId, right: true })).resolves.toMatchObject({
      feedback: { isCorrect: true },
      status: "ready",
    });

    await expect(answer(opened, { right: true })).resolves.toStrictEqual({ status: "invalidItem" });

    // Left halfway: the rest of the run is where it was.
    const resumed = await read();

    expect(resumed.progress).toHaveLength(1);

    expect(resumed.practice.map(({ mistakeId }) => mistakeId)).toStrictEqual(
      opened.practice.slice(1).map(({ mistakeId }) => mistakeId),
    );

    await expect(
      finishMistakePractice({
        answerIds: resumed.progress.flatMap(({ answerId }) => answerId ?? []),
        ended: true,
        goalId: goal.id,
        timeZone: "UTC",
      }),
    ).resolves.toMatchObject({ result: { brainPower: expect.any(Number), correct: 1, total: 1 } });

    // The next run asks only the question the first one never reached.
    const next = await read();

    expect(next.practice.map(({ mistakeId }) => mistakeId)).toContain(
      opened.practice[1]?.mistakeId,
    );
  });

  it("keeps a missed question under its rule, as a mistake to practice again", async () => {
    const { first, pattern, second } = await setUp();

    await expect(readNotebook()).resolves.toMatchObject({
      availability: { ready: 3 },
      rules: [{ id: pattern.id, mistakeIds: [first.id, second.id], title: RULE.title }],
    });

    await expect(answer(await read(), { right: false })).resolves.toMatchObject({
      feedback: { isCorrect: false, lessonResult: { savedMistake: true } },
      status: "ready",
    });

    const notebook = await readNotebook();
    const missed = notebook.mistakes.find(({ snapshot }) => snapshot.question === SENTENCES[0]);

    expect(missed).toMatchObject({ practiceAvailable: true, status: "open" });
    expect(notebook.rules).toMatchObject([{ mistakeIds: [first.id, second.id, missed?.id] }]);

    // Only a new question joins the notebook: an old mistake is already there.
    await answer(await read(), { right: true });
    const old = await read();

    expect(old.practice[0]?.mistakeId).toBe(first.id);

    await expect(answer(old, { right: false })).resolves.toMatchObject({
      feedback: { isCorrect: false, lessonResult: { savedMistake: false } },
      status: "ready",
    });
  });

  it("leaves a rule out of practice on another skill, so no miss lands on the wrong one", async () => {
    const { first, goal, second } = await setUp();

    const items = await db
      .selectDistinct({ skillId: tables.planItems.skillId })
      .from(tables.planItems)
      .where(matching.planItems({ plan: { goalId: goal.id }, skillId: { isNotNull: true } }));

    const [ruleSkill, otherSkill] = items.map(({ skillId }) => skillId ?? "");
    const [source, shared] = [first, second].toSorted((a, b) => a.id.localeCompare(b.id));

    await Promise.all([
      db
        .update(tables.mistakes)
        .set({ skillId: ruleSkill })
        .where(eq(tables.mistakes.id, foundRow(source).id)),
      db
        .update(tables.mistakes)
        .set({ skillId: otherSkill })
        .where(eq(tables.mistakes.id, foundRow(shared).id)),
    ]);

    const input = { goalId: goal.id, includeAllFormats: true, timeZone: "UTC" };

    await expect(getMistakePractice({ ...input, skillId: otherSkill })).resolves.toMatchObject({
      practice: [{ mistakeId: shared?.id }],
    });

    await expect(getMistakePractice({ ...input, skillId: ruleSkill })).resolves.toMatchObject({
      practice: [
        { lesson: { step: { content: { question: SENTENCES[0] } } } },
        { lesson: { step: { content: { question: SENTENCES[1] } } } },
        { mistakeId: source?.id },
      ],
    });
  });

  it("leaves room for the mistakes when an older rule holds ten questions", async () => {
    const { pattern } = await setUp();

    await db
      .update(tables.mistakePatterns)
      .set({
        content: {
          ...RULE,
          drill: Array.from({ length: 10 }, (_, index) => ({
            answer: "since",
            asked: false,
            feedback: "Marca o começo.",
            id: randomUUID(),
            options: ["since", "for"],
            sentence: `I've lived here ___ ${2010 + index}.`,
          })),
        },
      })
      .where(eq(tables.mistakePatterns.id, pattern.id));

    await expect(readNotebook()).resolves.toMatchObject({ availability: { ready: 3 } });

    const opened = await read();
    await answer(opened, { right: true });
    const resumed = await read();

    expect(opened.practice).toHaveLength(8);
    expect(resumed.practice).toHaveLength(7);
  });

  it("asks a question once when two answers arrive together, and never for another learner", async () => {
    const { user } = await setUp();
    const batch = await read();

    const outcomes = await Promise.all([
      answer(batch, { right: true }),
      answer(batch, { right: true }),
    ]);

    expect(outcomes.map(({ status }) => status).toSorted()).toStrictEqual(["invalidItem", "ready"]);
    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(1);

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(answer(batch, { right: true })).resolves.toStrictEqual({ status: "notFound" });
  });
});
