import { db, eq, foundRow, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { saveMockAnswer } from "./save-mock-answer";
import { submitMockSection } from "./submit-mock-section";

const NOW = new Date("2026-10-13T12:00:00.000Z");

async function textSitting(format: "typed" | "essay") {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const content = {
    acceptedAnswers: ["went"],
    context: null,
    keyPoints: ["Uses the past tense"],
    question: "Describe what happened yesterday.",
    rubric: [
      { criterion: "Clarity", description: "A clear account" },
      { criterion: "Sequence", description: "Events follow a logical order" },
    ],
    sampleAnswer: "went",
    sampleOutline: "Describe the events in order.",
  };

  const items = await Promise.all([
    itemFixture({ content, format, skillId: skill.id }),
    itemFixture({ content, format, skillId: skill.id }),
  ]);

  const itemIds = items.map((item) => item.id);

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
              essays: format === "essay" ? itemIds : [],
              itemIds: format === "typed" ? itemIds : [],
              minutes: 1,
              name: "Written answers",
              questions: format === "typed" ? 2 : 0,
              routing: null,
            },
          ],
          shape: null,
          startTime: null,
          timeZone: null,
          timedOutSections: [],
          wrongPenalty: 1,
        },
        sectionStartedAt: NOW,
        startedAt: NOW,
        userId: user.id,
      })
      .returning(),
  );

  mockSession(user.id);

  const save = (text: string) =>
    saveMockAnswer({
      blockId: mock.id,
      input: { answer: { text }, durationMs: 5000, flagged: false, itemId: items[0].id },
    });

  return { mock, save, user };
}

describe("cleared text in an abandoned mock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    { format: "typed", text: "   " },
    { format: "essay", text: "   " },
  ] as const)(
    "leaves a cleared $format draft ($text) unanswered and unscored",
    async ({ format, text }) => {
      const { mock, save, user } = await textSitting(format);

      await expect(save("An answer I changed my mind about.")).resolves.toStrictEqual({
        status: "saved",
      });

      await expect(save(text)).resolves.toStrictEqual({ status: "saved" });

      const draft = foundRow(
        await db.query.mockExamAnswers.findFirst({ where: { mockExamId: mock.id } }),
      );

      expect(draft.answer).toStrictEqual({ text });

      vi.setSystemTime(new Date(NOW.getTime() + 12 * MS_PER_MINUTE));

      await expect(getMock(mock.id)).resolves.toMatchObject({ mock: { status: "expired" } });

      await expect(
        submitMockSection({ blockId: mock.id, input: {}, section: 0 }),
      ).resolves.toMatchObject({ status: "expired" });

      await expect(finishMock({ blockId: mock.id, input: {} })).resolves.toMatchObject({
        status: "expired",
      });

      await expect(db.$count(tables.attempts, eq(tables.attempts.userId, user.id))).resolves.toBe(
        0,
      );

      await expect(
        db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id)),
      ).resolves.toBe(0);

      await expect(
        db.query.mockExams.findFirst({ where: { id: mock.id } }).then(foundRow),
      ).resolves.toMatchObject({ finishedAt: null, result: null });
    },
  );

  it.each(["typed", "essay"] as const)(
    "keeps a %s sitting with half its answers genuinely written",
    async (format) => {
      const { mock, save } = await textSitting(format);

      await expect(save("  A real answer.  ")).resolves.toStrictEqual({ status: "saved" });

      vi.setSystemTime(new Date(NOW.getTime() + 12 * MS_PER_MINUTE));

      await expect(getMock(mock.id)).resolves.toMatchObject({ mock: { status: "running" } });
    },
  );
});
