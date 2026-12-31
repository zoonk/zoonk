import { db, foundRow } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "./_test-utils/exam-structure";
import { examStructureSchema } from "./blueprint-contract";
import { findTopicFrequencyLookup, recordTopicFrequency } from "./record-topic-frequency";
import { getTopicFrequencySource, listOwnTopicLevels, listTopicLevels } from "./topic-frequency";

const citation = { passage: "…", sourceId: "notice" };

const NATUREZA = [
  "Moléculas, células e tecidos",
  "Hereditariedade e diversidade da vida",
  "Ecologia e ciências ambientais",
  "A Mecânica e o funcionamento do Universo",
];

const structure = blueprintStructure({
  formats: [{ citation, description: "Cinco opções", kind: "multipleChoice", options: 5 }],
  subjects: [
    subject("Ciências da Natureza e suas Tecnologias", { questions: 45, topics: NATUREZA }),
    subject("Redação", { questions: 45, topics: ["Texto dissertativo-argumentativo"] }),
  ],
});

describe(recordTopicFrequency, () => {
  it("looks up how often a shared exam's topics are asked once, and the plan then reads it", async () => {
    const blueprint = await examBlueprintFixture({
      board: "Inep",
      name: "ENEM",
      role: null,
      structure,
    });

    await expect(
      findTopicFrequencyLookup({ examBlueprintId: blueprint.id }),
    ).resolves.toStrictEqual({
      board: "Inep",
      boardSubjects: [{ name: "Ciências da Natureza e suas Tecnologias", topics: NATUREZA }],
      exam: "ENEM",
      subjects: [{ name: "Ciências da Natureza e suas Tecnologias", topics: NATUREZA }],
    });

    await recordTopicFrequency({
      examBlueprintId: blueprint.id,
      subjects: [
        {
          basis: "questões de 2009 a 2024",
          name: "Ciências da Natureza e suas Tecnologias",
          source: { title: "Assuntos que mais caem", url: "https://example.com/enem" },
          topics: [
            { appearances: 41, level: "high", topic: "Hereditariedade e diversidade da vida" },
          ],
        },
      ],
    });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(
      listTopicLevels({
        structure: examStructureSchema.parse(stored.structure),
        topicFrequency: [],
      }),
    ).toStrictEqual([
      {
        level: "high",
        subject: "Ciências da Natureza e suas Tecnologias",
        topic: "Hereditariedade e diversidade da vida",
      },
    ]);

    await expect(findTopicFrequencyLookup({ examBlueprintId: blueprint.id })).resolves.toBeNull();

    await recordTopicFrequency({ examBlueprintId: blueprint.id, subjects: [] });

    const again = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(
      examStructureSchema
        .parse(again.structure)
        .pastTopicFrequency?.subjects.map((item) => item.name),
    ).toStrictEqual(["Ciências da Natureza e suas Tecnologias"]);
  });

  it("keeps what a lookup that couldn't reach every subject found, and leaves the rest to the next one", async () => {
    const humanas = [
      "Cultura e história",
      "Espaço geográfico",
      "Trabalho e sociedade",
      "Cidadania",
    ];

    const blueprint = await examBlueprintFixture({
      board: "Inep",
      name: "ENEM",
      role: null,
      structure: {
        ...structure,
        subjects: [
          subject("Ciências da Natureza e suas Tecnologias", { questions: 45, topics: NATUREZA }),
          subject("Ciências Humanas e suas Tecnologias", { questions: 45, topics: humanas }),
        ],
      },
    });

    await recordTopicFrequency({
      complete: false,
      examBlueprintId: blueprint.id,
      subjects: [
        {
          basis: "questões de 2009 a 2024",
          name: "Ciências da Natureza e suas Tecnologias",
          source: { title: "Assuntos que mais caem", url: "https://example.com/enem" },
          topics: [
            { appearances: 41, level: "high", topic: "Hereditariedade e diversidade da vida" },
            { appearances: 12, level: "low", topic: "A Mecânica e o funcionamento do Universo" },
          ],
        },
      ],
    });

    await expect(
      findTopicFrequencyLookup({ examBlueprintId: blueprint.id }),
    ).resolves.toMatchObject({
      subjects: [{ name: "Ciências Humanas e suas Tecnologias", topics: humanas }],
    });
  });

  it("never looks up a private blueprint read from a learner's material", async () => {
    const owner = await userFixture();
    const blueprint = await examBlueprintFixture({ board: "Inep", ownerId: owner.id, structure });

    await expect(findTopicFrequencyLookup({ examBlueprintId: blueprint.id })).resolves.toBeNull();
  });
});

describe("what an exam's board asks in its other exams", () => {
  it("is kept apart from this exam's own papers, so no screen shows it as theirs", async () => {
    const blueprint = await examBlueprintFixture({ board: "Cebraspe", structure });
    const [natureza] = structure.subjects;

    const rated = {
      basis: "questões do Cebraspe de 2020 a 2025",
      name: natureza?.name ?? "",
      source: { title: null, url: "https://example.com/cebraspe" },
      topics: [{ appearances: 9, level: "high" as const, topic: NATUREZA[0] ?? "" }],
    };

    await recordTopicFrequency({
      complete: false,
      examBlueprintId: blueprint.id,
      subjects: [{ ...rated, scope: "board" }],
    });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    const read = { structure: examStructureSchema.parse(stored.structure), topicFrequency: [] };

    expect(listTopicLevels(read)).toMatchObject([{ level: "high", scope: "board" }]);
    expect(listOwnTopicLevels(read)).toStrictEqual([]);
    expect(getTopicFrequencySource({ ...read, subject: rated })).toBeNull();
  });
});
