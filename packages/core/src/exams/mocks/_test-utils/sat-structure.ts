import { blueprintStructure } from "../../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { type MockCandidate } from "../mock-plan";
import { mockCandidate } from "./mock-candidate";

const citation = { passage: "", sourceId: "notice" };

const READING = { minutes: 32, questions: 27 };
const MATH = { minutes: 35, questions: 22 };

function satModule(name: string, size: { minutes: number; questions: number }) {
  return { day: 1, kind: "objective" as const, name, ...size };
}

function format(described: Partial<ExamStructure["formats"][number]>) {
  return { citation, description: "", kind: "multipleChoice" as const, options: 4, ...described };
}

/** The digital SAT: two sections, each two separately timed modules whose second adapts. */
export function satStructure(): ExamStructure {
  return blueprintStructure({
    formats: [
      format({ sections: ["Reading and Writing"] }),
      format({ sections: ["Math"], share: 0.75 }),
      format({ kind: "numeric", options: null, sections: ["Math"], share: 0.25 }),
    ],
    mock: {
      adaptive: true,
      scoring: { description: "", method: "itemResponseTheory" },
      sections: [
        satModule("Reading and Writing, module 1", READING),
        { ...satModule("Reading and Writing, module 2", READING), breakAfterMinutes: 10 },
        satModule("Math, module 1", MATH),
        satModule("Math, module 2", MATH),
      ],
      timeLimitMinutes: 134,
    },
    subjects: [
      { citation, name: "Reading and Writing", questions: 54, topics: [], weight: null },
      { citation, name: "Math", questions: 44, topics: [], weight: null },
    ],
  });
}

export function satBank(area: string, key: string, count: number): MockCandidate[] {
  return Array.from({ length: count }, (_, index) =>
    mockCandidate({
      area,
      difficulty: 0,
      format: key,
      itemFormat: key.startsWith("numeric") ? "numeric" : "multipleChoice",
      itemId: `${area}-${key}-${index}`,
      skillId: area,
    }),
  );
}
