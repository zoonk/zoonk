import { randomUUID } from "node:crypto";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintExtraction,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { findDomainShares } from "@zoonk/ai/tasks/research/find-domain-shares";
import { findPartNumbers } from "@zoonk/ai/tasks/research/find-part-numbers";
import { readSubjectTopics } from "@zoonk/ai/tasks/research/read-subject-topics";
import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { toBlueprintContent } from "@zoonk/core/library/exams/blueprint-content";
import {
  examEditionSchema,
  examStructureSchema,
} from "@zoonk/core/library/exams/blueprint-contract";
import { listBlueprintFacts } from "@zoonk/core/library/exams/blueprint-facts";
import { findNoticeReading } from "@zoonk/core/library/exams/notice-reading";
import { saveExamBlueprint } from "@zoonk/core/library/exams/save-exam-blueprint";
import { loadLearnerBlueprint } from "@zoonk/core/library/exams/words/learner-exam";
import { storeWebSource } from "@zoonk/core/library/sources/web-sources";
import { prisma } from "@zoonk/db";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readNoticeAgainWorkflow } from "../freshness/read-notice-again-workflow";
import { ensureExamWords } from "./exam-words";

const PROVENANCE = {
  costUsd: 0,
  generatedAt: "2026-11-01T12:00:00.000Z",
  latencyMs: 1,
  model: "google/gemini-3.8-flash",
  promptVersion: "v1",
  provider: "google",
  requestedModel: "google/gemini-3.8-flash",
  runId: "r1",
  usage: {},
};

const TASK = { provenance: PROVENANCE, systemPrompt: "", usage: {} as never, userPrompt: "" };

function answerFormatsWithNone() {
  vi.mocked(extractQuestionFormats).mockResolvedValue({ ...TASK, data: [] });
}

const TOTAL_LINE = "The FE exam has 110 questions and lasts 5 hours and 20 minutes.";

const CHOICE_LINE =
  "Candidates take the FE exam in the one discipline they choose at registration.";

const CIVIL_LINE = "FE Civil: 110 questions.";
const MECHANICAL_LINE = "FE Mechanical: 110 questions.";
const CHEMICAL_LINE = "FE Chemical: 110 questions.";
const NOTICE = [TOTAL_LINE, CHOICE_LINE, CIVIL_LINE, MECHANICAL_LINE, CHEMICAL_LINE].join("\n");

function discipline({
  choiceGroup,
  line,
  name,
}: {
  choiceGroup: string | null;
  line: string;
  name: string;
}): BlueprintExtraction["subjects"][number] {
  const passages = [{ document: 1, passage: line }];

  return {
    choiceGroup,
    group: null,
    matrix: [],
    name,
    onlyFor: [],
    otherGroups: [],
    partOf: null,
    passages: choiceGroup ? [...passages, { document: 1, passage: CHOICE_LINE }] : passages,
    questions: 110,
    shortName: name.replace("FE ", ""),
    topicHeadings: [],
    topics: [],
    weight: null,
  };
}

function reading(choiceGroup: string | null): BlueprintExtraction {
  return {
    choiceGroups: [],
    dates: [],
    edition: {
      oneDatePerCandidate: false,
      passages: [{ document: 1, passage: TOTAL_LINE }],
      questionCount: 110,
      timeZone: null,
      year: 2026,
    },
    formats: [],
    mock: null,
    reusePolicy: { document: null, passage: null, pastQuestions: "unknown" },
    rules: [],
    subjects: [
      discipline({ choiceGroup, line: CIVIL_LINE, name: "FE Civil" }),
      discipline({ choiceGroup, line: MECHANICAL_LINE, name: "FE Mechanical" }),
    ],
    testedLanguage: null,
    topicFrequency: [],
  };
}

const SAT_DOMAINS = [
  { heading: "Algebra", percent: 35, topic: "Linear equations in one variable" },
  { heading: "Advanced Math", percent: 35, topic: "Nonlinear functions" },
  {
    heading: "Problem-Solving and Data Analysis",
    percent: 15,
    topic: "Ratios, rates, proportional relationships, and units",
  },
  { heading: "Geometry and Trigonometry", percent: 15, topic: "Area and volume" },
];

function domainLine(domain: (typeof SAT_DOMAINS)[number]): string {
  return `${domain.heading} ≈${domain.percent}%`;
}

const SAT_NOTICE = [
  "The Math section has 44 questions.",
  ...SAT_DOMAINS.flatMap((domain) => [domainLine(domain), domain.topic]),
].join("\n");

function satReading(): BlueprintExtraction {
  return {
    ...reading(null),
    edition: {
      oneDatePerCandidate: false,
      passages: [],
      questionCount: null,
      timeZone: null,
      year: 2026,
    },
    subjects: [
      {
        ...discipline({
          choiceGroup: null,
          line: "The Math section has 44 questions.",
          name: "Math",
        }),
        questions: 44,
        shortName: "Math",
        topicHeadings: SAT_DOMAINS.map((domain) => ({
          firstTopic: domain.topic,
          name: domain.heading,
        })),
        topics: SAT_DOMAINS.map((domain) => domain.topic),
      },
    ],
  };
}

async function storedExam({ extraction = reading("Discipline"), notice = NOTICE } = {}) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(notice, { headers: { "content-type": "text/plain" } }),
  );

  const source = await storeWebSource({
    kind: "official",
    language: "en",
    publisher: "NCEES",
    title: "FE exam",
    topic: "exam",
    url: `https://ncees.example/${randomUUID()}.txt`,
  });

  const documents = [{ sourceId: source.id, text: notice }];
  const facts = listBlueprintFacts({ documents, extraction });

  const read = toBlueprintContent({
    documents,
    extraction,
    facts,
    noticeUrl: source.url,
    sourceHash: source.contentHash,
    supportedIds: facts.map((fact) => fact.id),
  });

  const content = { ...read, edition: { ...read.edition, annexHashes: {} } };

  const identity = {
    board: null,
    country: "US",
    language: "en",
    name: `FE exam ${randomUUID()}`,
    ownerId: null,
    role: null,
  };

  const saved = await saveExamBlueprint({
    content: {
      ...content,
      edition: { ...content.edition, check: { checkedAt: new Date().toISOString(), problems: [] } },
    },
    identity,
    provenance: PROVENANCE,
    sourceId: source.id,
  });

  return { blueprint: saved.blueprint, identity, source };
}

async function readStored(id: string) {
  const row = await prisma.examBlueprint.findUniqueOrThrow({ where: { id } });

  return {
    edition: examEditionSchema.parse(row.edition),
    row,
    structure: examStructureSchema.parse(row.structure),
  };
}

const WHOLE = {
  kind: "wholeExamSubjects",
  subjects: ["FE Civil", "FE Mechanical"],
  total: 110,
} as const;

describe("a reading whose subjects each hold the whole exam", () => {
  beforeEach(() => {
    answerFormatsWithNone();

    vi.mocked(checkExamReading).mockResolvedValue({
      ...TASK,
      data: { missingSubjects: [], statedCounts: [] },
    });

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) => ({
      ...TASK,
      data: { supportedIds: facts.map((fact) => fact.id) },
    }));
  });

  it("is read once more, told which subjects, and set aside when it still has them", async () => {
    const { blueprint, identity, source } = await storedExam();

    vi.mocked(extractExamBlueprint).mockResolvedValue({ ...TASK, data: reading(null) });

    await expect(readNoticeAgainWorkflow({ examBlueprintId: blueprint.id })).resolves.toStrictEqual(
      { status: "read" },
    );

    expect(extractExamBlueprint).toHaveBeenCalledTimes(2);
    expect(vi.mocked(extractExamBlueprint).mock.calls[0]?.[0].corrections).toStrictEqual([]);

    expect(vi.mocked(extractExamBlueprint).mock.calls[1]?.[0].corrections).toStrictEqual([WHOLE]);

    const stored = await readStored(blueprint.id);

    expect(stored.row.noticeRereadSource).toBeNull();

    expect(stored.structure.subjects.map((subject) => subject.choiceGroup)).toStrictEqual([
      "Discipline",
      "Discipline",
    ]);

    expect(stored.edition.setAside).toMatchObject({
      problems: [WHOLE],
      sourceHash: source.contentHash,
    });

    await expect(findNoticeReading({ identity, sourceId: source.id })).resolves.toMatchObject({
      confirmed: {
        subjects: [
          expect.objectContaining({ name: "FE Civil" }),
          expect.objectContaining({ name: "FE Mechanical" }),
        ],
      },
      problems: [WHOLE],
      read: true,
    });
  });

  it("saves the corrected re-read when it reads them as options of one choice", async () => {
    const { blueprint, source } = await storedExam();

    vi.mocked(extractExamBlueprint)
      .mockResolvedValueOnce({ ...TASK, data: reading(null) })
      .mockResolvedValueOnce({ ...TASK, data: reading("Discipline") });

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    const stored = await readStored(blueprint.id);

    expect(
      vi.mocked(extractExamBlueprint).mock.calls.map(([input]) => input.namedSubjects),
    ).toStrictEqual([
      ["FE Civil", "FE Mechanical"],
      ["FE Civil", "FE Mechanical"],
    ]);

    expect(stored.row.noticeRereadSource).toBe(source.contentHash);
    expect(stored.edition.setAside).toBeUndefined();
  });
});

function withChemical(choiceGroup: string | null): BlueprintExtraction {
  const base = reading("Discipline");
  const chemical = discipline({ choiceGroup, line: CHEMICAL_LINE, name: "FE Chemical" });
  return { ...base, subjects: [...base.subjects, chemical] };
}

describe("a re-read of the same notice", () => {
  beforeEach(() => {
    answerFormatsWithNone();

    vi.mocked(checkExamReading).mockResolvedValue({
      ...TASK,
      data: { missingSubjects: [], statedCounts: [] },
    });
  });

  it("keeps the options and counts it stored when the check refuses them, and checks what it reads anew", async () => {
    const { blueprint } = await storedExam();
    const stored = reading("Discipline");

    const chemical = discipline({
      choiceGroup: "Discipline",
      line: CHEMICAL_LINE,
      name: "FE Chemical",
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue({
      ...TASK,
      data: { ...stored, subjects: [...stored.subjects, chemical] },
    });

    // The check refuses every claim on the two options the stored reading doesn't name first.
    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) => ({
      ...TASK,
      data: {
        supportedIds: facts.map((fact) => fact.id).filter((id) => !/^subjects\.[12]\b/u.test(id)),
      },
    }));

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    const { structure } = await readStored(blueprint.id);

    expect(
      structure.subjects.map(({ choiceGroup, name, questions }) => ({
        choiceGroup,
        name,
        questions,
      })),
    ).toStrictEqual([
      { choiceGroup: "Discipline", name: "FE Civil", questions: 110 },
      { choiceGroup: "Discipline", name: "FE Mechanical", questions: 110 },
    ]);
  });
});

describe("a reading whose counts outnumber the exam's", () => {
  beforeEach(() => {
    answerFormatsWithNone();

    vi.mocked(checkExamReading).mockResolvedValue({
      ...TASK,
      data: { missingSubjects: [], statedCounts: [] },
    });

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) => ({
      ...TASK,
      data: { supportedIds: facts.map((fact) => fact.id) },
    }));
  });

  it("is read once more, told the counts, when a choice's option was read as compulsory", async () => {
    const { blueprint } = await storedExam();

    vi.mocked(extractExamBlueprint)
      .mockResolvedValueOnce({ ...TASK, data: withChemical(null) })
      .mockResolvedValueOnce({ ...TASK, data: withChemical("Discipline") });

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    expect(extractExamBlueprint).toHaveBeenCalledTimes(2);

    expect(vi.mocked(extractExamBlueprint).mock.calls[1]?.[0].corrections).toStrictEqual([
      { kind: "countsOffTotal", sum: 220, total: 110 },
    ]);

    const stored = await readStored(blueprint.id);

    expect(stored.structure.subjects.map((subject) => subject.choiceGroup)).toStrictEqual([
      "Discipline",
      "Discipline",
      "Discipline",
    ]);
  });
});

describe("a reading whose subjects have headings", () => {
  beforeEach(() => {
    answerFormatsWithNone();

    vi.mocked(checkExamReading).mockResolvedValue({
      ...TASK,
      data: { missingSubjects: [], statedCounts: [] },
    });

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) => ({
      ...TASK,
      data: { supportedIds: facts.map((fact) => fact.id) },
    }));
  });

  it("saves each heading's official share of its subject, with the passage that states it", async () => {
    const { blueprint } = await storedExam({ extraction: satReading(), notice: SAT_NOTICE });
    vi.mocked(extractExamBlueprint).mockResolvedValue({ ...TASK, data: satReading() });

    vi.mocked(findDomainShares).mockResolvedValue({
      ...TASK,
      data: SAT_DOMAINS.map((domain) => ({
        basis: "questions" as const,
        document: 1,
        heading: domain.heading,
        passage: domainLine(domain),
        percent: { max: domain.percent, min: domain.percent },
        questions: null,
        subject: 1,
      })),
    });

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    expect(findDomainShares).toHaveBeenCalledWith(
      expect.objectContaining({
        subjects: [
          {
            headings: [
              "Algebra",
              "Advanced Math",
              "Problem-Solving and Data Analysis",
              "Geometry and Trigonometry",
            ],
            name: "Math",
          },
        ],
      }),
    );

    const { structure } = await readStored(blueprint.id);

    expect(structure.subjects[0]?.topicGroups?.map((group) => group.share)).toStrictEqual([
      0.35, 0.35, 0.15, 0.15,
    ]);

    expect(structure.subjects[0]?.topicGroups?.[0]?.citation?.passage).toBe("Algebra ≈35%");
  });

  it("words topics and headings from the subject read before publishing them", async () => {
    const read = satReading();
    const [math] = read.subjects;

    if (!math) {
      throw new Error("The SAT reading has no Math");
    }

    const draft = { ...read, subjects: [{ ...math, topicHeadings: [], topics: [] }] };
    const { blueprint } = await storedExam({ extraction: draft, notice: SAT_NOTICE });
    const key = { examBlueprintId: blueprint.id, language: "pt" };

    await ensureExamWords({ ...key, analytics: { contentScope: "shared" }, wait: "later" });

    vi.mocked(translateExamWords).mockImplementationOnce(async ({ lines }) => {
      const { structure } = await readStored(blueprint.id);

      expect(structure.subjects[0]?.topics).toStrictEqual([]);

      return {
        ...TASK,
        data: { words: Object.fromEntries(lines.map(({ text }) => [text, `Traduzido: ${text}`])) },
      };
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue({ ...TASK, data: draft });

    vi.mocked(findDomainShares).mockResolvedValue({ ...TASK, data: [] });

    vi.mocked(readSubjectTopics).mockResolvedValue({
      ...TASK,
      data: { matrix: [], topicHeadings: math.topicHeadings, topics: math.topics },
    });

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    expect(vi.mocked(readSubjectTopics).mock.calls.map(([input]) => input.subject)).toStrictEqual([
      0,
    ]);

    const { structure } = await readStored(blueprint.id);

    expect(structure.subjects[0]?.topics).toStrictEqual(math.topics);

    expect(structure.subjects[0]?.topicGroups?.map((group) => group.name)).toStrictEqual(
      SAT_DOMAINS.map((domain) => domain.heading),
    );

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      structure: {
        subjects: [
          {
            topicGroups: SAT_DOMAINS.map(({ heading }) => ({ name: `Traduzido: ${heading}` })),
            topics: math.topics?.map((topic) => `Traduzido: ${topic}`),
          },
        ],
      },
    });
  });

  it("keeps the syllabus it has when a subject's topics read keeps failing, instead of saving none", async () => {
    const read = satReading();
    const [math] = read.subjects;

    if (!math) {
      throw new Error("The SAT reading has no Math");
    }

    const { blueprint } = await storedExam({ extraction: read, notice: SAT_NOTICE });
    const before = await readStored(blueprint.id);

    vi.mocked(extractExamBlueprint).mockResolvedValue({
      ...TASK,
      data: { ...read, subjects: [{ ...math, topicHeadings: [], topics: [] }] },
    });

    vi.mocked(readSubjectTopics).mockRejectedValueOnce(new Error("The provider is down"));

    await expect(readNoticeAgainWorkflow({ examBlueprintId: blueprint.id })).rejects.toThrow(
      "The provider is down",
    );

    const after = await readStored(blueprint.id);

    expect(after.structure.subjects[0]?.topics).toStrictEqual(math.topics);
    expect(after.structure).toStrictEqual(before.structure);
  });
});

const PAPER_ONE_LINE = "Paper 1 has 40 questions: Physics 20, Chemistry 20.";
const PAPER_TWO_LINE = "Paper 2: Physics 14 questions, Chemistry 13 questions.";
const PAPERS_NOTICE = [PAPER_ONE_LINE, PAPER_TWO_LINE].join("\n");

function science(name: string): BlueprintExtraction["subjects"][number] {
  return {
    ...discipline({ choiceGroup: null, line: PAPER_ONE_LINE, name }),
    group: "Paper 1",
    otherGroups: ["Paper 2"],
    passages: [
      { document: 1, passage: PAPER_ONE_LINE },
      { document: 1, passage: PAPER_TWO_LINE },
    ],
    questions: 20,
    shortName: name,
  };
}

function twoPaperReading(): BlueprintExtraction {
  return {
    ...reading(null),
    edition: {
      oneDatePerCandidate: false,
      passages: [],
      questionCount: null,
      timeZone: null,
      year: 2026,
    },
    subjects: [science("Physics"), science("Chemistry")],
  };
}

describe("a reading whose subjects sit in two parts that count", () => {
  beforeEach(() => {
    answerFormatsWithNone();

    vi.mocked(checkExamReading).mockResolvedValue({
      ...TASK,
      data: { missingSubjects: [], statedCounts: [] },
    });

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) => ({
      ...TASK,
      data: { supportedIds: facts.map((fact) => fact.id) },
    }));
  });

  it("saves each subject's numbers in the other part, with the passage that states them", async () => {
    const { blueprint } = await storedExam({
      extraction: twoPaperReading(),
      notice: PAPERS_NOTICE,
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue({ ...TASK, data: twoPaperReading() });

    vi.mocked(findPartNumbers).mockResolvedValue({
      ...TASK,
      data: [
        {
          maxPoints: null,
          pair: 2,
          questions: {
            document: 1,
            label: "questions",
            passage: "Paper 2: Physics 14 questions",
            value: 14,
          },
        },
      ],
    });

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    expect(findPartNumbers).toHaveBeenCalledWith(
      expect.objectContaining({
        pairs: [
          { part: "Paper 1", subject: "Physics" },
          { part: "Paper 2", subject: "Physics" },
          { part: "Paper 1", subject: "Chemistry" },
          { part: "Paper 2", subject: "Chemistry" },
        ],
      }),
    );

    const { structure } = await readStored(blueprint.id);

    expect(structure.subjects.map((subject) => subject.partNumbers ?? null)).toStrictEqual([
      [
        {
          citation: { passage: "Paper 2: Physics 14 questions", sourceId: expect.any(String) },
          maxPoints: null,
          part: "Paper 2",
          questions: 14,
        },
      ],
      null,
    ]);
  });

  it("saves the reading without them when their read fails", async () => {
    const { blueprint } = await storedExam({
      extraction: twoPaperReading(),
      notice: PAPERS_NOTICE,
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue({ ...TASK, data: twoPaperReading() });
    vi.mocked(findPartNumbers).mockRejectedValue(new Error("gateway down"));

    await readNoticeAgainWorkflow({ examBlueprintId: blueprint.id });

    const { row, structure } = await readStored(blueprint.id);

    expect(row.noticeRereadSource).not.toBeNull();

    expect(structure.subjects.map((subject) => subject.partNumbers ?? null)).toStrictEqual([
      null,
      null,
    ]);
  });
});
