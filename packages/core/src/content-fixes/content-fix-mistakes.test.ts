import { db, eq, foundRow, tables } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { asStoredJson } from "../_utils/stored-json";
import { gradeChoiceAnswer, parseChoiceItem } from "../learner/_utils/choice-items";
import { checkLessonStep } from "../lesson-player/check-lesson-step";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { refreshFixedMistakes } from "../mistakes/refresh-mistakes";
import {
  approve,
  proposeFix,
  publishedLesson,
  question,
  signInProposer,
} from "./_test-utils/content-fix-steps";

const YESTERDAY = new Date(Date.now() - 86_400_000);
const inlineProgram = "Two and two make: `const sum = 2 + 2; console.log(sum);`";
const program = "Two and two make:\n\n```javascript\nconst sum = 2 + 2;\nconsole.log(sum);\n```";

async function apply(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason: "Show the program as code" });
  const { key } = await signInStaffWithPasskey();

  await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
    fix: { status: "applied" },
  });

  return fix;
}

async function missedCheck() {
  const { check, lesson, reading } = await publishedLesson();

  await db
    .update(tables.steps)
    .set({ content: { ...question, context: inlineProgram } })
    .where(eq(tables.steps.id, check.id));

  const user = await signInLearner();
  const start = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });

  if (start.status !== "started") {
    throw new Error("run did not start");
  }

  await checkLessonStep({
    input: {
      answer: { kind: "check", optionId: "b" },
      durationMs: 3000,
      runId: start.run.runId,
      timeZone: "UTC",
    },
    stepId: check.id,
  });

  const mistake = foundRow(await db.query.mistakes.findFirst({ where: { userId: user.id } }));
  return { check, lesson, mistake, reading, user };
}

async function missedItem({
  answer,
  content,
  saveReplay = true,
}: {
  answer: Parameters<typeof gradeChoiceAnswer>[0]["answer"];
  content: ReturnType<typeof choiceItemContent>;
  saveReplay?: boolean;
}) {
  const skill = await skillFixture();

  const [item, user] = await Promise.all([
    itemFixture({ content, skillId: skill.id }),
    userFixture(),
  ]);

  const parsed = parseChoiceItem(item);

  if (!parsed) {
    throw new Error("Expected a choice item");
  }

  const { replay, ...legacy } = gradeChoiceAnswer({ answer, item: parsed }).snapshot;

  const mistake = await mistakeFixture({
    itemId: item.id,
    skillId: skill.id,
    snapshot: z
      .record(z.string(), z.json())
      .parse(asStoredJson(saveReplay ? { ...legacy, replay } : legacy)),
    userId: user.id,
  });

  return { item, mistake };
}

describe("an open mistake after staff correct its question", () => {
  it("replays the corrected screen through each lesson fix, graded again against the learner's pick", async () => {
    const { check, lesson, mistake, reading, user } = await missedCheck();

    await apply([
      {
        id: lesson.id,
        model: "Lesson",
        setScreens: {
          screens: [
            { id: reading.id },
            { content: { ...question, context: program }, id: check.id },
          ],
          version: 1,
        },
      },
    ]);

    const current = await db.query.steps.findMany({
      where: { lessonId: lesson.id, ...CURRENT_STEPS },
    });

    const intro = current.find(({ kind }) => kind !== "check");
    const moved = current.find(({ kind }) => kind === "check");

    if (!intro || !moved) {
      throw new Error("Expected the fixed lesson's screens");
    }

    await apply([
      {
        id: lesson.id,
        model: "Lesson",
        setScreens: { screens: [{ id: intro.id }, { id: moved.id }], version: 2 },
      },
    ]);

    const corrected = foundRow(
      await db.query.steps.findFirst({
        where: { kind: "check", lessonId: lesson.id, ...CURRENT_STEPS },
      }),
    );

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: {
        answer: "5",
        correctAnswer: "4",
        explanation: "That's two and three.",
        question: `${program}\n\nWhat is 2 + 2?`,
        replay: { lesson: { step: { content: { context: program }, id: corrected.id } } },
      },
      status: "open",
      stepId: corrected.id,
    });

    await db
      .update(tables.mistakes)
      .set({ missedAt: YESTERDAY })
      .where(eq(tables.mistakes.id, mistake.id));

    mockSession(user.id);

    await expect(
      getMistakePractice({ includeAllFormats: true, timeZone: "UTC" }),
    ).resolves.toMatchObject({
      practice: [
        {
          lesson: { step: { content: { context: program }, id: corrected.id } },
          mistakeId: mistake.id,
        },
      ],
      status: "ready",
    });
  });

  it("closes the mistake when the correction makes the learner's pick the right answer", async () => {
    const { check, mistake } = await missedCheck();
    const [right, wrong] = question.options;

    if (!right || !wrong) {
      throw new Error("Expected two options");
    }

    await apply([
      {
        id: check.id,
        model: "Step",
        set: {
          content: {
            ...question,
            context: inlineProgram,
            options: [
              { ...right, isCorrect: false },
              { ...wrong, isCorrect: true },
            ],
          },
        },
      },
    ]);

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({ fixedAt: expect.any(Date), status: "fixed", stepId: check.id });
  });

  it("replays a practice question's new words with the learner's same pick", async () => {
    const choice = choiceItemContent("Which rule applies here?");
    const [right, wrong, ...others] = choice.options;

    if (!right || !wrong) {
      throw new Error("Expected two options");
    }

    const { item, mistake } = await missedItem({ answer: { selectedIndex: 1 }, content: choice });

    const reworded = {
      ...choice,
      options: [
        { ...right, text: "The rule as stated" },
        { ...wrong, reason: "That reverses the rule." },
        ...others,
      ],
      question: "Which rule applies in this case?",
    };

    await apply([{ id: item.id, model: "Item", set: { content: reworded } }]);

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: {
        answer: wrong.text,
        correctAnswer: "The rule as stated",
        explanation: "That reverses the rule. It follows the rule.",
        question: "Which rule applies in this case?",
        replay: { item: { content: reworded, id: item.id }, kind: "item" },
      },
      status: "open",
    });
  });

  it("refreshes an entry saved before replays existed, keeping a pick whose words hold a semicolon", async () => {
    const base = choiceItemContent("Which step comes first?");
    const [right, wrong, ...others] = base.options;

    if (!right || !wrong) {
      throw new Error("Expected two options");
    }

    const choice = { ...base, options: [right, { ...wrong, text: "Stop; then retry" }, ...others] };

    const { item, mistake } = await missedItem({
      answer: { selectedIndex: 1 },
      content: choice,
      saveReplay: false,
    });

    const reworded = { ...choice, question: "Which step comes first here?" };
    await apply([{ id: item.id, model: "Item", set: { content: reworded } }]);

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: {
        answer: "Stop; then retry",
        question: "Which step comes first here?",
        replay: { item: { content: reworded, id: item.id }, kind: "item" },
      },
      status: "open",
    });
  });

  it("keeps a multi-select pick whose words hold a semicolon when the question is reworded", async () => {
    const base = choiceItemContent("Which steps come first?");
    const [right, second, third, ...others] = base.options;

    if (!right || !second || !third) {
      throw new Error("Expected three options");
    }

    const choice = {
      ...base,
      options: [
        right,
        { ...second, isCorrect: true, misconception: null },
        { ...third, text: "Stop; then retry" },
        ...others,
      ],
      select: 2,
    };

    const { item, mistake } = await missedItem({
      answer: { selectedIndexes: [0, 2] },
      content: choice,
    });

    const reworded = { ...choice, question: "Which steps come first here?" };
    await apply([{ id: item.id, model: "Item", set: { content: reworded } }]);

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: {
        answer: "Right answer; Stop; then retry",
        question: "Which steps come first here?",
        replay: { item: { content: reworded }, kind: "item" },
      },
      status: "open",
    });
  });

  it("refreshes a missed activity with its reworded prompt", async () => {
    const { lesson } = await publishedLesson();

    const activity = await libraryStepFixture({
      content: playableStepContent.activity,
      kind: "activity",
      lessonId: lesson.id,
      position: 2,
    });

    const user = await signInLearner();
    const start = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });

    if (start.status !== "started") {
      throw new Error("run did not start");
    }

    await checkLessonStep({
      input: {
        answer: { answer: { kind: "numeric", value: 4 }, kind: "activity" },
        durationMs: 3000,
        runId: start.run.runId,
        timeZone: "UTC",
      },
      stepId: activity.id,
    });

    const mistake = foundRow(await db.query.mistakes.findFirst({ where: { userId: user.id } }));
    const prompt = "At 7 am it's −3 °C. By noon, it's 8 degrees warmer.";

    await apply([
      {
        id: activity.id,
        model: "Step",
        set: { content: { ...playableStepContent.activity, prompt } },
      },
    ]);

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: { replay: { lesson: { step: { content: { prompt }, id: activity.id } } } },
      status: "open",
    });
  });

  it("keeps the copy the learner missed when the fix also redraws the screen's picture", async () => {
    const { check, mistake } = await missedCheck();
    const pictures = { mediaAssetId: null, optionPictures: [] };

    await db.transaction((tx) =>
      refreshFixedMistakes(tx, {
        items: [],
        screens: [
          {
            after: {
              content: { ...question, context: program },
              id: check.id,
              pictures: { ...pictures, mediaAssetId: crypto.randomUUID() },
            },
            before: { content: { ...question, context: inlineProgram }, id: check.id, pictures },
            kind: "check",
          },
        ],
      }),
    );

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({
      snapshot: { replay: { lesson: { step: { content: { context: inlineProgram } } } } },
      status: "open",
    });
  });
});
