import { describe, expect, it } from "vitest";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { toChosenStructure } from "../choices/exam-choices";
import { planOptionMock } from "./mock-option-plan";
import { listMockOptions } from "./mock-options";
import { type MockCandidate } from "./mock-plan";

const citation = { passage: "…", sourceId: "notice" };

function paper({
  questions,
  subjects,
}: {
  questions: number;
  subjects: Pick<
    ExamStructure["subjects"][number],
    "choiceGroup" | "group" | "name" | "questions"
  >[];
}): ExamStructure {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "", method: "raw" },
      sections: [{ day: null, kind: "objective", minutes: 120, name: "Prova Objetiva", questions }],
      timeLimitMinutes: 120,
      totalQuestions: questions,
    },
    rules: [],
    subjects: subjects.map((subject) => ({ citation, topics: [], weight: null, ...subject })),
  };
}

function halfSeats(structure: ExamStructure): Record<string, number> {
  const areas = structure.subjects.map(({ name }) => name);

  const option = listMockOptions({ goalAreas: areas, structure }).find(
    ({ kind }) => kind === "half",
  );

  if (!option) {
    throw new Error("Expected a half mock");
  }

  const candidates = areas.flatMap((area) =>
    Array.from({ length: 12 }, (_, index): MockCandidate => ({
      answered: false,
      area,
      difficulty: index,
      itemFormat: "multipleChoice",
      itemId: `${area}:${index}`,
      skillId: area,
    })),
  );

  const plan = planOptionMock({ candidates, option, structure });
  const asked = plan.sections.flatMap(({ itemIds }) => itemIds);

  return Object.fromEntries(
    areas.map((area) => [area, asked.filter((id) => id.startsWith(`${area}:`)).length]),
  );
}

describe("a single paper whose blocks do not state a count", () => {
  it("keeps the Matura half-mock quotas after picking an option", () => {
    const structure = paper({
      questions: 12,
      subjects: [
        { choiceGroup: "Opcje", group: "Nauki", name: "Biologia", questions: 5 },
        { group: "Nauki", name: "Geografia", questions: 1 },
        { group: "Podstawowe", name: "Matematyka", questions: 6 },
        { group: "Podstawowe", name: "Polski", questions: 2 },
        { choiceGroup: "Opcje", group: "Nauki", name: "Chemia", questions: 5 },
      ],
    });

    const chosen = toChosenStructure({
      picks: { examChoices: [{ group: "Opcje", subjects: ["Biologia"] }], examSubjects: [] },
      structure,
    });

    expect(halfSeats(chosen)).toStrictEqual({
      Biologia: 2,
      Geografia: 0,
      Matematyka: 3,
      Polski: 1,
    });
  });

  it("keeps an Informatics seat in the TJPB half mock with no specialty picked", () => {
    const structure = paper({
      questions: 4,
      subjects: [
        { group: "Línguas", name: "Português", questions: 1 },
        { group: "Línguas", name: "Inglês", questions: 1 },
        { group: "Conhecimentos Gerais", name: "Noções de Informática", questions: 2 },
        { group: "Conhecimentos Gerais", name: "Legislação", questions: 3 },
        {
          choiceGroup: "Especialidade",
          group: "Conhecimentos Específicos",
          name: "Direito",
          questions: 4,
        },
        {
          choiceGroup: "Especialidade",
          group: "Conhecimentos Específicos",
          name: "Administração",
          questions: 4,
        },
      ],
    });

    const chosen = toChosenStructure({ picks: { examChoices: [], examSubjects: [] }, structure });

    expect(halfSeats(chosen)).toStrictEqual({
      Inglês: 0,
      Legislação: 1,
      "Noções de Informática": 1,
      Português: 0,
    });
  });
});
