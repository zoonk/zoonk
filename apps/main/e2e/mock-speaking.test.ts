import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { createAnytimeMockLearner } from "./anytime-mock-fixtures";
import { expect, test } from "./fixtures";
import { CHARACTER_REPLY, answerLiveCalls } from "./live-peer";
import { openAs } from "./study-flow";

const SPEAKING = "Prueba 4: Expresión e interacción orales";

const TASKS = [
  { name: "Tarea 1: Valorar propuestas y conversar sobre ellas", task: "t1" },
  { name: "Tarea 2: Describir una situación imaginada a partir de una fotografía", task: "t2" },
  { name: "Tarea 3: Opinar sobre los datos de una encuesta", task: "t3" },
];

const CARD = {
  instructions: ["Lea las propuestas y valore al menos cuatro de ellas."],
  photos: [],
  prompts: ["Crear más carriles bici"],
  summary: "Avalie as propostas e converse com a examinadora.",
  table: null,
  text: null,
};

function taskCall({
  done,
  goalId,
  name,
  sectionId,
  task,
  userId,
}: {
  done: boolean;
  goalId: string;
  name: string;
  sectionId: string;
  task: string;
  userId: string;
}) {
  return db
    .insert(tables.languageConversations)
    .values({
      goalId,
      kind: "examSpeaking",
      language: "en",
      level: "B2",
      liveModel: "google/gemini-live-1",
      minutes: 7,
      scenario: {
        character: { name: "Lucía", place: "Sala de examen", role: "examinadora" },
        characterBrief: "Give the instruction and listen.",
        examTask: { card: CARD, exam: "dele", level: "B2", task },
        hints: [],
        objectives: [{ description: CARD.summary, label: name }],
        openingLine: "Buenos días.",
        situation: CARD.summary,
        title: name,
      },
      sectionId,
      targetLanguage: "es",
      titleSnapshot: name,
      userId,
      ...(done
        ? { endedAt: new Date(), spokenSeconds: 380, startedAt: new Date(), status: "completed" }
        : {}),
    })
    .returning()
    .then(foundRow);
}

async function createSpeakingMock() {
  const { goal, user } = await createAnytimeMockLearner({ plus: true });
  const sectionId = randomUUID();

  await db
    .update(tables.goals)
    .set({ targetLanguage: "es", title: "DELE B2" })
    .where(eq(tables.goals.id, goal.id));

  const calls = await Promise.all(
    TASKS.map(({ name, task }, index) =>
      taskCall({ done: index < 1, goalId: goal.id, name, sectionId, task, userId: user.id }),
    ),
  );

  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions: {
          day: null,
          examQuestions: null,
          fullLength: true,
          partialCredit: "allOrNothing",
          purpose: "practice",
          reused: 0,
          scoring: "raw",
          sections: [
            {
              essays: [],
              itemIds: [],
              kind: "speaking",
              minutes: 40,
              name: SPEAKING,
              questions: 0,
              routing: null,
              speakingSectionId: sectionId,
            },
          ],
          shape: { area: null, day: null, kind: "full" },
          startTime: null,
          timeZone: null,
          timedOutSections: [],
          wrongPenalty: 1,
        },
        goalId: goal.id,
        sectionStartedAt: new Date(),
        startedAt: new Date(),
        userId: user.id,
      })
      .returning(),
  );

  return { calls, goal, mock, user };
}

test.describe("Mock speaking sections", () => {
  test("a task's call saves its completion and returns to the mock for hand-in", async ({
    browser,
  }) => {
    const { calls, mock, user } = await createSpeakingMock();

    const page = await openAs(browser, user);

    await answerLiveCalls(page, "answers");
    await page.goto(`/mock/${mock.id}`);
    await page.getByRole("listitem").nth(1).getByRole("link", { name: "Start" }).click();

    await expect(page).toHaveURL(new RegExp(`/conversation/${calls[1]?.id}\\?mock=`, "u"));

    await page.getByRole("button", { name: "Start call" }).click();
    await page.getByRole("textbox", { name: "Type your reply" }).fill("Me parece una buena idea.");
    await page.keyboard.press("Enter");
    const transcript = page.getByRole("log", { name: "Conversation" });

    await expect(transcript.getByText(CHARACTER_REPLY)).toBeVisible();

    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expect(page).toHaveURL(new RegExp(`/mock/${mock.id}$`, "u"));
    await expect(page.getByRole("listitem").nth(1)).toContainText("Done");

    await expect(
      db.query.languageConversations
        .findFirst({ where: { id: foundRow(calls[1]).id } })
        .then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await page.getByRole("button", { exact: true, name: "Hand in" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Hand in" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "No estimate" })).toBeVisible();

    await page.context().close();
  });
});
