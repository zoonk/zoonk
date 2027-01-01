import { randomUUID } from "node:crypto";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { writeHeardQuestions } from "@zoonk/ai/tasks/schools/write-heard-questions";
import { claimWriting } from "@zoonk/core/library/official-units/claim-writing";
import { type ContentStage, db, foundRow, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { getSpeechClipKey } from "../../../../../packages/core/src/audio/speech-clip-key";
import { solveLikeTheKeys } from "../_test-utils/solved-items";
import { writeContentWorkflow } from "./write-content-workflow";

vi.mock("@zoonk/ai/tasks/items/generate-items", () => ({ generateItems: vi.fn() }));
vi.mock("@zoonk/ai/tasks/items/solve-items", () => ({ solveItems: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-heard-questions", () => ({ writeHeardQuestions: vi.fn() }));

// copied-on-purpose: these run before every import, so no shared file can hold them.
vi.mock("@zoonk/ai/tasks/audio/voice-clip-with-model", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  voiceClipWithModel: vi.fn(async () => ({ reason: "No voice in this test", status: "rejected" })),
}));

const ASKED = 3;
const LEVELS = ["easy", "medium", "hard", "easy", "medium"] as const;
const BY_TEST = { model: "test", promptVersion: "test", runId: "test" };

const answer = (data: unknown) => taskResult(data) as never;

async function claimSet({ skillId, stage }: { skillId: string; stage: ContentStage }) {
  const claim = await claimWriting({
    canWait: false,
    items: [
      {
        gradeKey: "6",
        itemId: skillId,
        language: "en",
        minutes: 10,
        pieces: ["questions"],
        questions: ASKED,
        stage,
        subjectKey: "math",
      },
    ],
    payment: {
      limits: [],
      organizationId: randomUUID(),
      payer: "contract",
      subscriptionId: randomUUID(),
    },
  });

  const key = claim.status === "claimed" ? claim.runs[0] : undefined;

  if (!key) {
    throw new Error("Expected a claim");
  }

  return key;
}

const run = (key: Parameters<typeof writeContentWorkflow>[0]) =>
  start(writeContentWorkflow, [key]).then(({ returnValue }) => returnValue);

const readBank = (skillId: string) =>
  db.query.items.findMany({ orderBy: { difficulty: "asc" }, where: { skillId } });

const readSet = (itemId: string) =>
  db.query.contentWritings.findFirst({ where: { itemId, piece: "questions" } }).then(foundRow);

async function makeMedia(kind: "audio" | "image", prompt: string): Promise<string> {
  const id = randomUUID();

  await db
    .insert(tables.mediaAssets)
    .values({
      ...BY_TEST,
      generatedAt: new Date(),
      id,
      kind,
      ...(kind === "audio" && { language: "en" }),
      mimeType: kind === "audio" ? "audio/mpeg" : "image/webp",
      prompt,
      reuseKey:
        kind === "audio" ? getSpeechClipKey({ language: "en", text: prompt }) : `test:${id}`,
      url: `https://media.example/${id}`,
    });

  return id;
}

/** A lesson a child hears, with a screen for each of these, drawn. */
async function makeHeardLesson({ names, skillId }: { names: readonly string[]; skillId: string }) {
  const { id: lessonId } = await libraryLessonFixture({
    contentStatus: "completed",
    stage: "firstReaders",
    visibility: "public",
  });

  await lessonSkillFixture({ lessonId, skillId });
  const pictures = await Promise.all(names.map((name) => makeMedia("image", name)));

  await db
    .insert(tables.steps)
    .values(
      names.map((name, position) => ({
        ...BY_TEST,
        content: { heard: {}, image: { alt: name, prompt: name }, text: `Look at ${name}.` },
        generatedAt: new Date(),
        kind: "explanation" as const,
        lessonId,
        mediaAssetId: pictures[position],
        position,
        skillId,
      })),
    );

  return pictures;
}

describe("writing questions on a press", () => {
  let skillId: string;

  beforeEach(async () => {
    ({ id: skillId } = await skillFixture({ visibility: "public" }));

    vi.mocked(solveItems).mockReset().mockImplementation(solveLikeTheKeys);
  });

  it("puts as many as were asked for in the bank, and a run that takes over pays for none again", async () => {
    vi.mocked(generateItems)
      .mockReset()
      .mockImplementation(async ({ count }) =>
        answer({
          items: LEVELS.slice(0, count).map((difficulty, index) => ({
            context: null,
            difficulty,
            fixedOrder: false,
            format: "multipleChoice",
            options: [true, false, false].map((isCorrect, option) => ({
              isCorrect,
              misconception: isCorrect ? null : "Mixes the two up",
              reason: `Why ${index}-${option}`,
              text: `Answer ${index}-${option}`,
            })),
            question: `What is ${index} of ${skillId}?`,
            visual: null,
          })),
        }),
      );

    const key = await claimSet({ skillId, stage: "children" });

    // It dies after they were written and before anybody solved them.
    vi.mocked(solveItems).mockRejectedValue(new Error("No answer"));

    await expect(run(key)).rejects.toThrow("No answer");
    await expect(readBank(skillId)).resolves.toStrictEqual([]);

    vi.mocked(solveItems).mockImplementation(solveLikeTheKeys);
    await run(key);

    expect(generateItems).toHaveBeenCalledOnce();
    await expect(readSet(skillId)).resolves.toMatchObject({ state: "written", tries: 2 });

    await expect(readBank(skillId)).resolves.toMatchObject(
      Array.from({ length: ASKED }, () => ({ organizationId: null, stage: "children" })),
    );

    // Nothing is left for a third.
    await run(key);

    await expect(readBank(skillId)).resolves.toHaveLength(ASKED);
  });

  it("asks a child who can't read yet with the lesson's own pictures, and keeps out what nobody can say", async () => {
    // Letters alone: a picture's words with a number in them ask for something written.
    const tag = skillId.replaceAll(/\d|-/gu, "");
    const names = ["a duck", "a chair"].map((name) => `${name} ${tag}`);
    const pictures = await makeHeardLesson({ names, skillId });
    const silent = `Which one has legs of wood, ${tag}?`;
    const said = ["Which one swims", "Which one flies"].map((words) => `${words}, ${tag}?`);

    await Promise.all(
      [...said, ...names, ...names.map((name) => `It's ${name}.`)].map((text) =>
        makeMedia("audio", text),
      ),
    );

    const write = (questions: readonly string[]) =>
      answer({
        questions: questions.map((says) => ({
          difficulty: "easy",
          options: names.map((name, index) => ({
            feedback: `It's ${name}.`,
            isRight: index === 0,
            picture: { from: "lesson", number: index + 1 },
            says: name,
          })),
          picture: null,
          says,
          words: null,
        })),
      });

    vi.mocked(writeHeardQuestions)
      .mockReset()
      .mockResolvedValueOnce(write([...said, silent]))
      .mockResolvedValue(write([silent]));

    await run(await claimSet({ skillId, stage: "firstReaders" }));

    const bank = await readBank(skillId);

    expect(bank.map(({ content }) => content)).toMatchObject(
      said.map((question) => ({ options: [{}, {}], question })),
    );

    // Each answer is a picture the lesson already had.
    for (const { content } of bank) {
      const stored = JSON.stringify(content);

      expect(pictures.every((assetId) => stored.includes(assetId))).toBe(true);
    }

    expect(bank.every(({ stage }) => stage === "firstReaders")).toBe(true);
    await expect(readSet(skillId)).resolves.toMatchObject({ state: "written" });
  });
});
