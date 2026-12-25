import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { vi } from "vitest";
import { taskResult } from "../../_test-utils/recorded-outputs";

/** Writes each asked skill's tap questions as steps to put in order, which no guess gets right. */
function writeTapQuestions() {
  vi.mocked(generatePlacementItems).mockImplementation(async (params) =>
    taskResult({
      skills: params.skills.map((skill) => ({
        quick: [],
        requests: [],
        taps: Array.from({ length: skill.tapCount }, (_, index) => ({
          difficulty: "medium" as const,
          format: "order" as const,
          question: `Ordene a síntese de proteínas. (${index})`,
          reason: "Cada etapa depende da anterior.",
          steps: ["Transcrição", "Saída do RNA", "Tradução", "Dobramento"],
        })),
      })),
    }),
  );
}

/** A goal whose learner said they know a topic's basics, so its plan passed over it, still to confirm. */
export async function passedOverTopic({ organizationId }: { organizationId?: string } = {}) {
  const user = await userFixture();

  const [goal, nucleus] = await Promise.all([
    goalFixture({ details: { placementDeclined: true }, organizationId, userId: user.id }),
    skillFixture({ name: "Identificar as funções do núcleo" }),
  ]);

  await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        {
          area: "Biologia",
          lessons: 1,
          name: nucleus.name,
          round: 0,
          skillId: nucleus.id,
          weight: null,
        },
      ],
    },
    inputsKey: "stages:claims",
    settings: { baseChoices: [{ choice: "skip", skillId: nucleus.id }] },
  });

  writeTapQuestions();

  return { goal, nucleus, user };
}
