import {
  choiceItemContent,
  itemFixture,
  itemSetFixture,
  skillFixture,
} from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockLearnerFixture, startFullMock } from "./_test-utils/mock-learner";
import { getMock } from "./get-mock";
import { type MockView } from "./mock-contract";
import { submitMockSection } from "./submit-mock-section";

const CITATION = { passage: "From the notice.", sourceId: "source" };
const SUBJECT = "Reading";
const QUESTIONS = 6;
const SINGLES = 4;
const PASSAGE = "The town's library opened on Sundays last year. Visits rose by a third.";

async function setsSetup() {
  const [user, blueprint, skill] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      structure: {
        formats: [],
        mock: {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "", method: "raw" },
          sections: [
            { day: null, kind: "objective", minutes: 12, name: SUBJECT, questions: QUESTIONS },
          ],
          timeLimitMinutes: 12,
          totalQuestions: QUESTIONS,
        },
        rules: [],
        subjects: [
          { citation: CITATION, name: SUBJECT, questions: QUESTIONS, topics: [], weight: null },
        ],
      },
    }),
    skillFixture({ name: `${SUBJECT} ${crypto.randomUUID()}` }),
  ]);

  const { goal } = await mockLearnerFixture({
    blueprintId: blueprint.id,
    skills: [{ area: SUBJECT, skill }],
    userId: user.id,
  });

  const set = await itemSetFixture({
    content: { source: "A town paper.", text: PASSAGE, title: "Sunday openings" },
    examBlueprintId: blueprint.id,
    mockOnly: true,
  });

  const inSet = await Promise.all(
    [0, 1, 2].map((setPosition) =>
      itemFixture({
        content: choiceItemContent(`On the text, question ${setPosition + 1}?`),
        examBlueprintId: blueprint.id,
        mockOnly: true,
        setId: set.id,
        setPosition,
        skillId: skill.id,
      }),
    ),
  );

  await Promise.all(
    Array.from({ length: SINGLES }, () =>
      itemFixture({
        content: choiceItemContent(),
        examBlueprintId: blueprint.id,
        mockOnly: true,
        skillId: skill.id,
      }),
    ),
  );

  return {
    id: await startFullMock(goal.id),
    setId: set.id,
    setItemIds: inSet.map((item) => item.id),
  };
}

async function readMock(id: string): Promise<MockView> {
  const result = await getMock(id);

  if (result.status !== "ready") {
    throw new Error("Expected the mock");
  }

  return result.mock;
}

describe("a mock with questions that share a text", () => {
  it("asks the set whole, its questions together in order with the text, and shows the text in the review", async () => {
    const { id, setId, setItemIds } = await setsSetup();
    const started = await readMock(id);
    const questions = started.current?.questions ?? [];
    const first = questions.findIndex((question) => question.set?.id === setId);

    expect(questions).toHaveLength(QUESTIONS);

    expect(questions.slice(first, first + 3).map((question) => question.itemId)).toStrictEqual(
      setItemIds,
    );

    expect(questions[first]?.set).toMatchObject({
      count: 3,
      kind: "text",
      position: 0,
      text: PASSAGE,
      title: "Sunday openings",
    });

    expect(questions[first + 2]?.set).toMatchObject({ position: 2 });

    await submitMockSection({ blockId: id, input: { timeZone: "UTC" }, section: 0 });
    const finished = await readMock(id);
    const reviewed = finished.review.find((entry) => entry.itemId === setItemIds[1]);

    expect(reviewed).toMatchObject({ outcome: "blank", set: { id: setId, position: 1 } });
  });
});
