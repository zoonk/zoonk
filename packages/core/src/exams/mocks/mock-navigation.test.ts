import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { type SectionNavigation } from "../../library/exams/blueprint-contract";
import { mockLearnerFixture, startFullMock } from "./_test-utils/mock-learner";
import { pick } from "./_test-utils/practice-sitting";
import { getMock } from "./get-mock";
import { type MockView } from "./mock-contract";
import { saveMockAnswer } from "./save-mock-answer";

const CITATION = { passage: "From the notice.", sourceId: "source" };
const QUESTIONS = 6;

const GMAT_LIKE: SectionNavigation = {
  answerChanges: 2,
  forwardOnly: true,
  itemSeconds: null,
  mustAnswer: true,
};

async function navigationSetup(navigation: SectionNavigation) {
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
            {
              day: null,
              kind: "objective",
              minutes: 12,
              name: "Quantitative Reasoning",
              navigation,
              questions: QUESTIONS,
            },
          ],
          timeLimitMinutes: 12,
          totalQuestions: QUESTIONS,
        },
        rules: [],
        subjects: [
          {
            citation: CITATION,
            name: "Quantitative Reasoning",
            questions: QUESTIONS,
            topics: [],
            weight: null,
          },
        ],
      },
    }),
    skillFixture({ name: `Quantitative Reasoning ${crypto.randomUUID()}` }),
  ]);

  const { goal } = await mockLearnerFixture({
    blueprintId: blueprint.id,
    skills: [{ area: "Quantitative Reasoning", skill }],
    userId: user.id,
  });

  await Promise.all(
    Array.from({ length: QUESTIONS }, () =>
      itemFixture({
        content: choiceItemContent(),
        examBlueprintId: blueprint.id,
        mockOnly: true,
        skillId: skill.id,
      }),
    ),
  );

  const id = await startFullMock(goal.id);
  const mock = await readMock(id);
  return { id, itemIds: (mock.current?.questions ?? []).map((item) => item.itemId) };
}

async function readMock(id: string): Promise<MockView> {
  const result = await getMock(id);

  if (result.status !== "ready") {
    throw new Error("Expected the mock");
  }

  return result.mock;
}

describe("a mock section that moves like the real exam's", () => {
  it("never goes back to a question once left, and its end review changes only so many answers", async () => {
    const { id, itemIds } = await navigationSetup(GMAT_LIKE);
    const [first, second, third, fourth] = itemIds;

    const started = await readMock(id);

    expect(started.sections[0]?.navigation).toStrictEqual(GMAT_LIKE);

    await pick({ index: 0, itemId: first ?? "", mockId: id });
    await pick({ index: 0, itemId: second ?? "", mockId: id });

    await expect(pick({ index: 1, itemId: second ?? "", mockId: id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(pick({ index: 1, itemId: first ?? "", mockId: id })).resolves.toStrictEqual({
      status: "locked",
    });

    await expect(
      saveMockAnswer({
        blockId: id,
        input: {
          answer: { selectedIndex: 0 },
          durationMs: 9000,
          flagged: true,
          itemId: first ?? "",
        },
      }),
    ).resolves.toStrictEqual({ status: "saved" });

    const reloaded = await readMock(id);

    expect(reloaded.current).toMatchObject({ changedItemIds: [], changesLeft: 2, resume: 1 });

    for (const itemId of itemIds.slice(2)) {
      // oxlint-disable-next-line no-await-in-loop -- One question after another, in order.
      await pick({ index: 0, itemId, mockId: id });
    }

    await expect(pick({ index: 1, itemId: first ?? "", mockId: id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(pick({ index: 1, itemId: third ?? "", mockId: id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(pick({ index: 0, itemId: first ?? "", mockId: id })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(pick({ index: 1, itemId: fourth ?? "", mockId: id })).resolves.toStrictEqual({
      status: "locked",
    });

    const reviewed = await readMock(id);

    expect(reviewed.current).toMatchObject({ changesLeft: 0, resume: QUESTIONS - 1 });
    expect(new Set(reviewed.current?.changedItemIds)).toStrictEqual(new Set([first, third]));
  });

  it("keeps a section that moves freely as it was: any answer changes, and it opens again past the last answer", async () => {
    const { id, itemIds } = await navigationSetup({
      answerChanges: null,
      forwardOnly: false,
      itemSeconds: 90,
      mustAnswer: false,
    });

    const [first, second] = itemIds;

    await pick({ index: 0, itemId: first ?? "", mockId: id });
    await pick({ index: 0, itemId: second ?? "", mockId: id });

    await expect(pick({ index: 1, itemId: first ?? "", mockId: id })).resolves.toStrictEqual({
      status: "saved",
    });

    const free = await readMock(id);

    expect(free.current).toMatchObject({ changedItemIds: [], changesLeft: null, resume: 2 });
  });
});
