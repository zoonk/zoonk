import { nameTopicSkills } from "@zoonk/ai/tasks/plans/topic-skill-names";
import { describe, expect, it, vi } from "vitest";
import { nameUncoveredTopicSkills } from "./name-topic-skills";

vi.mock(import("@zoonk/ai/tasks/plans/topic-skill-names"), () => ({ nameTopicSkills: vi.fn() }));

const LINE =
  "in una certa situazione e date certe premesse, stabilire se un’affermazione è vera o falsa";

function skill(key: string, name: string, namedFromTopic?: boolean) {
  return {
    area: "Matematica di base",
    description: name,
    key,
    name,
    ...(namedFromTopic && { namedFromTopic }),
    topics: [name],
  };
}

describe(nameUncoveredTopicSkills, () => {
  it("names the skills a syllabus line named and keeps the rest", async () => {
    vi.mocked(nameTopicSkills).mockResolvedValue({
      data: [
        {
          description: "Valutare se un'affermazione segue dalle premesse date.",
          name: "Stabilire se un'affermazione è vera",
        },
        {
          description: "Trovare i massimi e i minimi relativi di una funzione.",
          name: "Trovare massimi e minimi relativi",
        },
      ],
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    const graph = await nameUncoveredTopicSkills({
      graph: {
        skills: [
          skill("equations", "Risolvere equazioni e sistemi lineari"),
          skill("coverage-1", LINE, true),
          skill("coverage-2", "massimi e minimi relativi", true),
        ],
      },
      language: "it",
    });

    expect(graph.skills.map(({ description, name }) => ({ description, name }))).toStrictEqual([
      {
        description: "Risolvere equazioni e sistemi lineari",
        name: "Risolvere equazioni e sistemi lineari",
      },
      {
        description: "Valutare se un'affermazione segue dalle premesse date.",
        name: "Stabilire se un'affermazione è vera",
      },
      {
        description: "Trovare i massimi e i minimi relativi di una funzione.",
        name: "Trovare massimi e minimi relativi",
      },
    ]);

    expect(vi.mocked(nameTopicSkills).mock.lastCall?.[0].topics).toStrictEqual([
      { description: LINE, name: LINE, subject: "Matematica di base" },
      {
        description: "massimi e minimi relativi",
        name: "massimi e minimi relativi",
        subject: "Matematica di base",
      },
    ]);
  });

  it("fails, so its step runs again, when the model leaves a topic skill unnamed", async () => {
    vi.mocked(nameTopicSkills).mockResolvedValue({
      data: [null],
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    await expect(
      nameUncoveredTopicSkills({
        graph: { skills: [skill("coverage-1", LINE, true)] },
        language: "it",
      }),
    ).rejects.toThrow("without a name");
  });
});
