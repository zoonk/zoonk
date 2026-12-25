import { type ExamStructure, type ScoredPart } from "../blueprint-contract";

type Subject = ExamStructure["subjects"][number];
type Mock = NonNullable<ExamStructure["mock"]>;

const citation = { passage: "…", sourceId: "notice" };

export function subject(name: string, extra: Partial<Subject>): Subject {
  return { citation, name, questions: null, topics: [], weight: null, ...extra };
}

export function part(name: string, questions: number | null, maxPoints: number | null): ScoredPart {
  return { citation, maxPoints, minimum: null, name, qualifying: false, questions };
}

export function exam({
  finalShares,
  marking,
  parts,
  sections = [],
  subjects,
}: {
  finalShares?: { parts: string[]; share: number }[];
  marking?: Mock["scoring"]["marking"];
  parts?: ScoredPart[];
  sections?: Mock["sections"];
  subjects: Subject[];
}): ExamStructure {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: {
        description: "",
        ...(finalShares && { finalShares: finalShares.map((term) => ({ ...term, citation })) }),
        marking,
        method: "raw",
        parts,
      },
      sections,
      timeLimitMinutes: null,
      totalQuestions: null,
    },
    rules: [],
    subjects,
  };
}
