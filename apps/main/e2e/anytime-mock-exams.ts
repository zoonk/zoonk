import { TWO_AREA_MOCK_STRUCTURE } from "@zoonk/testing/fixtures/sources";
import { blueprintStructure } from "../../../packages/core/src/library/exams/_test-utils/exam-structure";

const CITATION = { passage: "From the notice.", sourceId: "notice" };

const WRITTEN_PASS_MARK = "Aprovado quem obtiver no mínimo 4 dos 8 pontos (50%).";

const WRITTEN_STRUCTURE = blueprintStructure({
  formats: [
    {
      citation: CITATION,
      description: "Uma dissertação de até 30 linhas",
      kind: "essay",
      options: null,
    },
  ],
  mock: {
    scoring: { description: "", method: "raw" },
    sections: [
      { day: null, kind: "objective", minutes: 12, name: "Prova objetiva", questions: 8 },
      {
        day: null,
        kind: "written",
        minutes: 30,
        name: "Prova discursiva",
        questions: null,
        tasks: [{ count: 1, description: "Uma dissertação", key: "essay", lines: 30 }],
      },
    ],
    timeLimitMinutes: 42,
    totalQuestions: 8,
  },
  rules: [{ citation: CITATION, kind: "passMark", text: WRITTEN_PASS_MARK }],
  subjects: [
    { citation: CITATION, name: "Mathematics", questions: 8, topics: [], weight: null },
    { citation: CITATION, name: "Prova discursiva", questions: null, topics: [], weight: null },
  ],
});

export const WRITTEN_ESSAY = {
  context: "O controle externo da administração pública cabe ao Congresso Nacional.",
  keyPoints: ["Cites the constitution"],
  question: "Disserte sobre o controle externo da administração pública.",
  rubric: [
    { criterion: "Thesis", description: "A clear thesis" },
    { criterion: "Legal basis", description: "Cites the law" },
  ],
  sampleOutline: "Thesis, two arguments, conclusion.",
};

const ESSAY_CRITERIA = [
  { id: "thesis", name: "Thesis", points: null },
  { id: "law", name: "Legal basis", points: null },
];

/** The essay as a written prompt of the exam's one written task, as the prompt writer saves it. */
export function writtenEssayContent(skillId: string) {
  return {
    ...WRITTEN_ESSAY,
    writing: {
      aspects: ESSAY_CRITERIA.map(({ id, name }) => ({
        criterionId: id,
        description: name,
        points: null,
      })),
      assessedSkillIds: [skillId],
      criteria: ESSAY_CRITERIA,
      grading: { criteria: [], language: null, rounding: null, zeroing: [] },
      keySource: "practiceKey",
      lines: 30,
      minimumWords: 5,
      part: "Prova discursiva",
      points: null,
      taskKey: "essay",
      title: "Controle externo",
    },
  };
}

export function getStructure({ written }: { written: boolean }) {
  return written ? WRITTEN_STRUCTURE : TWO_AREA_MOCK_STRUCTURE;
}
