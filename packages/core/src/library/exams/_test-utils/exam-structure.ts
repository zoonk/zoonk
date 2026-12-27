import { type ExamStructure, type ScoredPart } from "../blueprint-contract";

type Subject = ExamStructure["subjects"][number];
type Mock = NonNullable<ExamStructure["mock"]>;

const citation = { passage: "…", sourceId: "notice" };

export function subject(name: string, extra: Partial<Subject> = {}): Subject {
  return { citation, name, questions: null, topics: [], weight: null, ...extra };
}

export function part(
  name: string,
  questions: number | null,
  maxPoints: number | null = null,
): ScoredPart {
  return { citation, maxPoints, minimum: null, name, qualifying: false, questions };
}

type MockAttrs = Partial<Mock> & Pick<Mock, "sections">;

/** An exam's structure with only what the case needs spelled out; the rest is what a notice leaves unsaid. */
export function blueprintStructure(
  attrs: Partial<Omit<ExamStructure, "mock">> & { mock: MockAttrs },
): ExamStructure & { mock: Mock };
export function blueprintStructure(
  attrs?: Partial<Omit<ExamStructure, "mock">> & { mock?: MockAttrs | null },
): ExamStructure;
export function blueprintStructure({
  mock,
  ...attrs
}: Partial<Omit<ExamStructure, "mock">> & { mock?: MockAttrs | null } = {}): ExamStructure {
  return {
    formats: [],
    mock: mock
      ? {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "", method: "raw" },
          timeLimitMinutes: null,
          totalQuestions: null,
          ...mock,
        }
      : null,
    rules: [],
    subjects: [],
    ...attrs,
  };
}

export function exam({
  finalShares,
  marking,
  method = "raw",
  parts,
  sections = [],
  subjects,
}: {
  finalShares?: { parts: string[]; share: number }[];
  marking?: Mock["scoring"]["marking"];
  method?: Mock["scoring"]["method"];
  parts?: ScoredPart[];
  sections?: Mock["sections"];
  subjects: Subject[];
}): ExamStructure {
  return blueprintStructure({
    mock: {
      scoring: {
        description: "",
        ...(finalShares && { finalShares: finalShares.map((term) => ({ ...term, citation })) }),
        marking,
        method,
        parts,
      },
      sections,
    },
    subjects,
  });
}
