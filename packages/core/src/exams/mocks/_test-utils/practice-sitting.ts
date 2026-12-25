import { db, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../../_test-utils/mock-session";
import { type MockConditions, mockConditionsSchema } from "../mock-contract";
import { saveMockAnswer } from "../save-mock-answer";

const EMPTY_SECTION = {
  breakAfterMinutes: 10,
  essays: [],
  itemIds: [],
  minutes: 20,
  name: null,
  questions: 0,
  routing: null,
};

export type SittingSection = Partial<MockConditions["sections"][number]>;

/** A practice mock a signed-in learner is sitting, with the given sections. */
export async function sittingFixture(
  sections: SittingSection[] = [{}, {}],
  owner: { goalId?: string; userId?: string } = {},
) {
  const signedUp = owner.userId ? null : await userFixture();
  const userId = owner.userId ?? signedUp?.id ?? "";

  const conditions = mockConditionsSchema.parse({
    day: null,
    examQuestions: null,
    fullLength: true,
    partialCredit: "allOrNothing",
    purpose: "practice",
    reused: 0,
    scoring: "raw",
    sections: sections.map((section) => ({ ...EMPTY_SECTION, ...section })),
    shape: null,
    startTime: null,
    timeZone: null,
    timedOutSections: [],
    wrongPenalty: 1,
  });

  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions,
        goalId: owner.goalId ?? null,
        sectionStartedAt: new Date(),
        startedAt: new Date(),
        userId,
      })
      .returning(),
  );

  mockSession(userId);
  return { mock, user: { id: userId } };
}

export async function choiceItems(count: number): Promise<string[]> {
  const skill = await skillFixture();
  const content = choiceItemContent();

  const items = await Promise.all(
    Array.from({ length: count }, () =>
      itemFixture({
        content: {
          ...content,
          options: [...content.options, { ...content.options[1], text: "Another wrong answer" }],
        },
        skillId: skill.id,
      }),
    ),
  );

  return items.map((item) => item.id);
}

/** A typed question whose other wordings need a model's verdict. */
export async function typedItem(knownSkillId?: string): Promise<string> {
  const skill = knownSkillId ? null : await skillFixture();

  const item = await itemFixture({
    content: {
      acceptedAnswers: ["went"],
      context: null,
      keyPoints: ["Uses the past tense of go"],
      question: "Complete the sentence: Yesterday she ____ (go) to school.",
      sampleAnswer: "went",
    },
    format: "typed",
    skillId: knownSkillId ?? skill?.id ?? "",
  });

  return item.id;
}

export function pick({ itemId, mockId, index }: { index: number; itemId: string; mockId: string }) {
  return saveMockAnswer({
    blockId: mockId,
    input: { answer: { selectedIndex: index }, durationMs: 5000, flagged: false, itemId },
  });
}

export function type({ itemId, mockId, text }: { itemId: string; mockId: string; text: string }) {
  return saveMockAnswer({
    blockId: mockId,
    input: { answer: { text }, durationMs: 5000, flagged: false, itemId },
  });
}

/** A typed answer's grade from the model, as the provider answers it. */
export function modelVerdict(isCorrect: boolean) {
  return {
    data: {
      corrections: [],
      feedback: isCorrect ? "Right." : '"Goed" isn\'t a word: the past of go is went.',
      isCorrect,
      keyPoints: [{ met: isCorrect, text: "Uses the past tense of go" }],
      method: "model" as const,
      score: Number(isCorrect),
      spelling: null,
    },
    provenance: null,
    systemPrompt: "",
    usage: null,
    userPrompt: "",
  };
}
