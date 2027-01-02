import { describe, expect, it } from "vitest";
import { blueprintStructure } from "./_test-utils/exam-structure";
import { type BlueprintContent } from "./blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";
import { findReadingProblems, listOpenProblems } from "./reading-check";

const NOTICE = [
  "| Área de conhecimento | Conteúdos de formação geral, Direitos Humanos, Direito do Consumidor, Filosofia do Direito, bem como Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB. |",
  "3.4.1. A prova objetiva, sem consulta, será composta de 80 (oitenta) questões.",
  "3.4.2. Direitos Humanos terá 6 (seis) questões.",
].join("\n");

const documents = [{ sourceId: "notice", text: NOTICE }];

function noticeSubject(name: string, questions: number | null, extra: object = {}) {
  return {
    citation: { passage: name, sourceId: "notice" },
    name,
    questions,
    topics: [],
    weight: null,
    ...extra,
  };
}

function reading(subjects: { name: string; questions?: number | null }[]): BlueprintContent {
  return {
    edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, questionCount: 80, sourceHash: "hash" },
    structure: blueprintStructure({
      subjects: subjects.map((subject) => ({
        citation: { passage: subject.name, sourceId: "notice" },
        group: null,
        name: subject.name,
        questions: subject.questions ?? null,
        shortName: null,
        topics: [],
        weight: null,
      })),
    }),
    topicFrequency: [],
  };
}

const ETHICS_PASSAGE =
  "Filosofia do Direito, bem como Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB.";

function findTotal(subjects: { name: string; questions?: number | null }[]) {
  return findReadingProblems({
    checked: [],
    content: reading(subjects),
    documents,
    findings: { missingSubjects: [], statedCounts: [] },
  });
}

/** What the check reports when it finds these names missing, each with the passage that names it. */
function findMissing({ content, names }: { content: BlueprintContent; names: [string, string][] }) {
  return findReadingProblems({
    checked: content.structure.subjects,
    content,
    documents,
    findings: {
      missingSubjects: names.map(([name, passage]) => ({ document: 1, name, passage })),
      statedCounts: [],
    },
  });
}

const MISSING_PHILOSOPHY = {
  citation: { passage: ETHICS_PASSAGE, sourceId: "notice" },
  kind: "missingSubject" as const,
  name: "Filosofia do Direito",
};

describe(findReadingProblems, () => {
  it("keeps a subject the notice names that the reading lacks, with the passage code found", () => {
    const content = reading([{ name: "Direitos Humanos" }, { name: "Filosofia do Direito" }]);

    const problems = findReadingProblems({
      checked: content.structure.subjects,
      content,
      documents,
      findings: {
        missingSubjects: [
          { document: 1, name: "Estatuto da Advocacia e da OAB", passage: ETHICS_PASSAGE },
          { document: 1, name: "Filosofia do Direito e Ética", passage: ETHICS_PASSAGE },
          { document: 1, name: "Direito Militar", passage: "Direito Militar terá 4 questões." },
        ],
        statedCounts: [],
      },
    });

    expect(problems).toStrictEqual([
      {
        citation: { passage: ETHICS_PASSAGE, sourceId: "notice" },
        kind: "missingSubject",
        name: "Estatuto da Advocacia e da OAB",
      },
    ]);
  });

  it("drops a subject the reading holds as a heading of another, such as a specialty's disciplines", () => {
    const passage = "Direitos Humanos terá 6 (seis) questões.";
    const base = reading([{ name: "Judiciária" }]);

    const content: BlueprintContent = {
      ...base,
      structure: {
        ...base.structure,
        subjects: base.structure.subjects.map((subject) => ({
          ...subject,
          topicGroups: [
            { name: "Direito Constitucional", topics: [] },
            { name: "Direitos Humanos e Tutela Coletiva", topics: [] },
          ],
        })),
      },
    };

    const problems = findMissing({
      content,
      names: [
        ["Direitos Humanos e Tutela Coletiva", passage],
        ["Direitos Humanos", passage],
        ["Filosofia do Direito", ETHICS_PASSAGE],
      ],
    });

    expect(problems).toStrictEqual([MISSING_PHILOSOPHY]);
  });

  it("drops a discipline a specialty holds as an item of its own syllabus, never one another subject only teaches", () => {
    const passage = "Direitos Humanos terá 6 (seis) questões.";
    const base = reading([{ name: "Inteligência de Dados" }, { name: "Formação geral" }]);
    const [profile, shared] = base.structure.subjects;

    const content: BlueprintContent = {
      ...base,
      structure: {
        ...base.structure,
        subjects: [
          { ...profile!, choiceGroup: "Perfil", topics: ["1. Direitos Humanos"] },
          { ...shared!, topics: ["2. Filosofia do Direito"] },
        ],
      },
    };

    const problems = findMissing({
      content,
      names: [
        ["Direitos Humanos", passage],
        ["Filosofia do Direito", ETHICS_PASSAGE],
      ],
    });

    expect(problems).toStrictEqual([MISSING_PHILOSOPHY]);

    expect(listOpenProblems({ problems, structure: content.structure })).toStrictEqual(problems);
  });

  it("keeps a finding a shorter heading of another subject only shares a word with", () => {
    const passage = "Direitos Humanos terá 6 (seis) questões.";
    const base = reading([{ name: "Prática Policial" }]);

    const content: BlueprintContent = {
      ...base,
      structure: {
        ...base.structure,
        subjects: base.structure.subjects.map((subject) => ({
          ...subject,
          topicGroups: [{ name: "Humanos", topics: [] }],
        })),
      },
    };

    const problems = findReadingProblems({
      checked: content.structure.subjects,
      content,
      documents,
      findings: {
        missingSubjects: [{ document: 1, name: "Direitos Humanos", passage }],
        statedCounts: [],
      },
    });

    expect(problems).toStrictEqual([
      {
        citation: { passage, sourceId: "notice" },
        kind: "missingSubject",
        name: "Direitos Humanos",
      },
    ]);
  });

  it("keeps a count the notice states for a subject only when its passage has that number", () => {
    const content = reading([{ name: "Direitos Humanos" }, { name: "Filosofia do Direito" }]);
    const passage = "3.4.2. Direitos Humanos terá 6 (seis) questões.";

    const problems = findReadingProblems({
      checked: content.structure.subjects,
      content,
      documents,
      findings: {
        missingSubjects: [],
        statedCounts: [
          { document: 1, passage, questions: 6, subject: 1 },
          { document: 1, passage, questions: 8, subject: 2 },
        ],
      },
    });

    expect(problems).toStrictEqual([
      {
        citation: { passage, sourceId: "notice" },
        kind: "missingCount",
        questions: 6,
        subject: "Direitos Humanos",
      },
    ]);
  });

  it("gives a checked count to the version of a discipline the check named", () => {
    const passage = "Analista – Área TI … Raciocínio lógico-matemático | 10";
    const logic = "Raciocínio Lógico e Matemático";

    const content = reading([
      { name: `${logic} (Contabilidade)`, questions: 5 },
      { name: `${logic} (TI)` },
    ]);

    const problems = findReadingProblems({
      checked: content.structure.subjects,
      content,
      documents: [{ sourceId: "notice", text: passage }],
      findings: {
        missingSubjects: [],
        statedCounts: [{ document: 1, passage, questions: 10, subject: 2 }],
      },
    });

    expect(problems).toContainEqual(
      expect.objectContaining({ kind: "missingCount", questions: 10, subject: `${logic} (TI)` }),
    );

    expect(problems).not.toContainEqual(
      expect.objectContaining({ subject: `${logic} (Contabilidade)` }),
    );
  });

  it("finds subjects' counts that don't add up to the exam's questions", () => {
    const content = reading([
      { name: "Direitos Humanos", questions: 6 },
      { name: "Filosofia do Direito", questions: 70 },
    ]);

    expect(
      findReadingProblems({
        checked: content.structure.subjects,
        content,
        documents,
        findings: { missingSubjects: [], statedCounts: [] },
      }),
    ).toStrictEqual([{ kind: "countsOffTotal", sum: 76, total: 80 }]);
  });

  it("finds counts that already outnumber the exam's questions, though some are unknown", () => {
    const specialties = ["Judiciária", "Contabilidade", "Banco de Dados"].map((name) => ({
      name,
      questions: 40,
    }));

    expect(findTotal([{ name: "Língua Portuguesa", questions: 10 }, ...specialties])).toStrictEqual(
      [{ kind: "countsOffTotal", sum: 130, total: 80 }],
    );

    expect(
      findTotal([{ name: "Língua Portuguesa", questions: 40 }, { name: "Raciocínio Lógico" }]),
    ).toStrictEqual([]);
  });

  it("adds up each specialty's test when its general part has subjects of its own", () => {
    const content = reading([]);
    const specialty = { choiceGroup: "Especialidade" };

    const check = (computing: string[]) =>
      findReadingProblems({
        checked: [],
        content: {
          ...content,
          edition: { ...content.edition, questionCount: 60 },
          structure: {
            ...content.structure,
            subjects: [
              noticeSubject("Língua Portuguesa", 10),
              noticeSubject("Ética", 5, { onlyFor: ["Judiciária"] }),
              noticeSubject("Informática", 5, { onlyFor: computing }),
              noticeSubject("Raciocínio Lógico", 5, { onlyFor: ["Contabilidade"] }),
              noticeSubject("Judiciária", 40, specialty),
              noticeSubject("Contabilidade", 40, specialty),
            ],
          },
        },
        documents,
        findings: { missingSubjects: [], statedCounts: [] },
      });

    expect(check(["Judiciária", "Contabilidade"])).toStrictEqual([]);
    expect(check(["Judiciária"])).toStrictEqual([{ kind: "countsOffTotal", sum: 55, total: 60 }]);
  });

  it("names subjects that each hold the whole exam, an exam taken in one of several versions", () => {
    const content = reading([]);

    const check = (subjects: BlueprintContent["structure"]["subjects"], questionCount = 110) =>
      findReadingProblems({
        checked: subjects,
        content: {
          ...content,
          edition: { ...content.edition, questionCount },
          structure: { ...content.structure, subjects },
        },
        documents,
        findings: { missingSubjects: [], statedCounts: [] },
      });

    expect(
      check([
        noticeSubject("Civil", 110),
        noticeSubject("Electrical and Computer", 110),
        noticeSubject("Mechanical", 110),
      ]),
    ).toStrictEqual([
      {
        kind: "wholeExamSubjects",
        subjects: ["Civil", "Electrical and Computer", "Mechanical"],
        total: 110,
      },
    ]);

    const discipline = { choiceGroup: "Discipline" };

    expect(
      check([
        noticeSubject("Civil", 110, discipline),
        noticeSubject("Mechanical", 110, discipline),
      ]),
    ).toStrictEqual([]);

    expect(check([noticeSubject("Paper 1", 80), noticeSubject("Paper 2", 80)], 160)).toStrictEqual(
      [],
    );
  });

  it("counts a choice's questions once, and an option counted inside another subject not again", () => {
    const content = reading([]);
    const choice = { choiceGroup: "Língua Estrangeira" };
    const inside = { ...choice, partOf: "Linguagens" };

    const check = (subjects: BlueprintContent["structure"]["subjects"]) =>
      findReadingProblems({
        checked: subjects,
        content: { ...content, structure: { ...content.structure, subjects } },
        documents,
        findings: { missingSubjects: [], statedCounts: [] },
      });

    expect(
      check([
        noticeSubject("Linguagens", 40),
        noticeSubject("Língua Inglesa", 5, choice),
        noticeSubject("Língua Espanhola", 5, choice),
        noticeSubject("Ciências Humanas", 35),
      ]),
    ).toStrictEqual([]);

    expect(
      check([
        noticeSubject("Linguagens", 45),
        noticeSubject("Língua Inglesa", 5, inside),
        noticeSubject("Língua Espanhola", null, inside),
        noticeSubject("Ciências Humanas", 35),
      ]),
    ).toStrictEqual([]);
  });

  it("finds what the reading stated that no check kept: the scale, the exam's day, a subject's topics", () => {
    const content = reading([
      { name: "Língua Portuguesa" },
      { name: "Direitos Humanos" },
      { name: "Redação" },
    ]);

    const scale = { fromPercent: null, max: 10, min: 0, name: null, passScore: 5, step: null };

    const read = {
      dates: [{ kind: "registrationEnd" as const }, { kind: "exam" as const }],
      mock: { scoring: { scale } },
      subjects: [
        { name: "Língua Portuguesa", topics: ["1. Crase", "2. Pontuação"] },
        { name: "Direitos Humanos", topics: [] },
        { name: "Direito Militar", topics: ["Hierarquia"] },
        { name: "Redação", topics: ["Texto dissertativo-argumentativo"] },
      ],
    };

    const findProblems = (kept: BlueprintContent) =>
      findReadingProblems({
        checked: read.subjects,
        content: kept,
        documents,
        findings: { missingSubjects: [], statedCounts: [] },
        read,
      });

    expect(findProblems(content)).toStrictEqual([
      { kind: "unconfirmed", part: "scale", subject: null },
      { kind: "unconfirmed", part: "examDate", subject: null },
      { kind: "unconfirmed", part: "topics", subject: "Língua Portuguesa" },
    ]);

    const [portuguese, rights, essay] = content.structure.subjects;

    const kept: BlueprintContent = {
      ...content,
      edition: {
        ...content.edition,
        dates: [
          {
            citation: { passage: "07/12/2025", sourceId: "notice" },
            date: "2025-12-07",
            kind: "exam",
            label: "Aplicação das provas",
            startTime: null,
          },
        ],
      },
      structure: {
        ...content.structure,
        mock: {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "", method: "raw", scale },
          sections: [],
          timeLimitMinutes: null,
          totalQuestions: 70,
        },
        subjects: [{ ...portuguese!, topics: ["Crase", "Pontuação"] }, rights!, essay!],
      },
    };

    expect(findProblems(kept)).toStrictEqual([]);
  });
});
