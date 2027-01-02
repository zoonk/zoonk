import { describe, expect, it } from "vitest";
import { DOCUMENTS, blueprintExtraction } from "./_test-utils/blueprint-extraction";
import { isUsableBlueprint, toBlueprintContent } from "./blueprint-content";
import { listBlueprintFacts, toCitedFacts } from "./blueprint-facts";
import { toReusePolicy } from "./blueprint-reuse-policy";

const DETAILS = /\.(?:day|description|minutes|questions|weight)$/u;

const perSubject = (value: number) => ({
  per: "subject" as const,
  unit: "questions" as const,
  value,
});

function readWith({
  extraction = blueprintExtraction(),
  keep,
}: {
  extraction?: ReturnType<typeof blueprintExtraction>;
  keep: (id: string) => boolean;
}) {
  const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction });

  return toBlueprintContent({
    documents: DOCUMENTS,
    extraction,
    facts,
    noticeUrl: "https://example.gov.br/edital.pdf",
    sourceHash: "hash",
    supportedIds: facts.map((fact) => fact.id).filter((id) => keep(id)),
  });
}

function keepsUnnamedPart(id: string) {
  return !["mock.sections.0", "mock.sections.0.questions"].includes(id);
}

const NEWS_TOTAL =
  "A objetiva, de caráter eliminatório e classificatório, será composta de 70 questões de múltipla escolha.";

const NEWS_ESSAY =
  "Já a discursiva (redação), de caráter eliminatório, avaliará as habilidades de escrita do candidato.";

const NEWS_DOCUMENTS = [{ sourceId: "news", text: `Prova\n${NEWS_TOTAL} ${NEWS_ESSAY}` }];

function readNewsPage({
  keep = () => true,
  subjects = [],
}: {
  keep?: (id: string) => boolean;
  subjects?: { name: string; passage: string; questions: number | null }[];
} = {}) {
  const base = blueprintExtraction();
  const [choice] = base.formats;

  const subject = (name: string, passage: string, questions: number | null) => ({
    ...base.subjects[1]!,
    name,
    passages: [{ document: 1, passage }],
    questions,
    shortName: name,
  });

  const extraction = blueprintExtraction({
    dates: [],
    edition: {
      oneDatePerCandidate: false,
      passages: [{ document: 1, passage: NEWS_TOTAL }],
      questionCount: 70,
      timeZone: null,
      year: null,
    },
    formats: [
      {
        ...choice!,
        count: { per: "exam", unit: "questions", value: 70 },
        countPassage: NEWS_TOTAL,
        passage: NEWS_TOTAL,
      },
      { ...choice!, description: "Redação", kind: "essay", passage: NEWS_ESSAY },
    ],
    mock: null,
    reusePolicy: { document: 1, passage: "", pastQuestions: "unknown" },
    rules: [],
    subjects: [
      subject("Discursiva (redação)", NEWS_ESSAY, null),
      ...subjects.map((item) => subject(item.name, item.passage, item.questions)),
    ],
  });

  const facts = listBlueprintFacts({ documents: NEWS_DOCUMENTS, extraction });

  return toBlueprintContent({
    documents: NEWS_DOCUMENTS,
    extraction,
    facts,
    noticeUrl: "https://www.tjsp.jus.br/Noticias/Noticia?codigoNoticia=108814",
    sourceHash: "hash",
    supportedIds: facts.map((fact) => fact.id).filter((id) => keep(id)),
  });
}

describe(toBlueprintContent, () => {
  it("keeps only facts both checks accepted, with their passages, and drops malformed dates", () => {
    const extraction = blueprintExtraction();
    const content = readWith({ extraction, keep: (id) => id !== "formats.0" });

    expect(content.structure.subjects).toStrictEqual([
      {
        citation: { passage: extraction.subjects[0]!.passages[0]!.passage, sourceId: "notice" },
        group: null,
        name: "Linguagens",
        questions: 45,
        shortName: null,
        topics: ["Língua Portuguesa", "Língua Estrangeira (Inglês ou Espanhol)"],
        weight: 0.25,
      },
    ]);

    expect(content.structure.formats).toStrictEqual([]);
    expect(content.structure.rules).toStrictEqual([]);
    expect(content.structure.mock?.citations).toHaveLength(2);
    expect(content.edition.dates.map((date) => date.date)).toStrictEqual(["2026-11-08"]);

    expect(content.edition).toMatchObject({
      noticeUrl: "https://example.gov.br/edital.pdf",
      sourceHash: "hash",
    });

    expect(isUsableBlueprint({ content, shared: true })).toBe(true);
  });

  it("keeps a subject, format and mock whose details the check rejected, leaving gaps", () => {
    const content = readWith({ keep: (id) => !DETAILS.test(id) });

    expect(content.structure.subjects[0]).toMatchObject({
      name: "Linguagens",
      questions: null,
      weight: null,
    });

    expect(content.structure.formats[0]).toMatchObject({ description: "", kind: "multipleChoice" });

    expect(content.structure.mock).toMatchObject({
      scoring: { description: "", method: "itemResponseTheory" },
      sections: [
        { day: null, minutes: null, name: "Linguagens", questions: null },
        { day: null, minutes: null, name: "Matemática", questions: null },
      ],
    });

    expect(isUsableBlueprint({ content, shared: true })).toBe(true);
  });

  it("keeps a format whose number of options the check rejected, without the number", () => {
    const extraction = blueprintExtraction();
    const [choice] = extraction.formats;

    const formats = (keep: (id: string) => boolean) =>
      readWith({
        extraction: { ...extraction, formats: [{ ...choice!, options: 5 }] },
        keep,
      }).structure.formats.map(({ kind, options }) => ({ kind, options }));

    expect(formats(() => true)[0]).toStrictEqual({ kind: "multipleChoice", options: 5 });

    expect(formats((id) => id !== "formats.0.options")[0]).toStrictEqual({
      kind: "multipleChoice",
      options: null,
    });
  });

  it("keeps a mock's sections only as a whole, a part confirmed by its own claim or its time, questions or tasks, and its days only when every one was kept", () => {
    const withoutSection = readWith({ keep: (id) => !id.startsWith("mock.sections.1") });
    const withoutName = readWith({ keep: (id) => id !== "mock.sections.1" });
    const withoutDay = readWith({ keep: (id) => id !== "mock.sections.1.day" });

    expect(withoutSection.structure.mock?.sections).toStrictEqual([]);

    expect(withoutName.structure.mock?.sections.map((section) => section.name)).toStrictEqual([
      "Linguagens",
      "Matemática",
    ]);

    expect(withoutDay.structure.mock?.sections).toStrictEqual([
      { day: null, kind: "objective", minutes: 330, name: "Linguagens", questions: 45, tasks: [] },
      { day: null, kind: "objective", minutes: null, name: "Matemática", questions: 45, tasks: [] },
    ]);
  });

  it("confirms the one part with questions in a paper of written parts by a kept total that equals its count", () => {
    const base = blueprintExtraction();
    const [objective, second] = base.mock?.sections ?? [];

    const parts = (kind: "listening" | "written", keep: (id: string) => boolean) => {
      const extraction = {
        ...base,
        mock: base.mock && {
          ...base.mock,
          sections: [objective!, { ...second!, kind, questions: null }],
          totalQuestions: 45,
        },
      };

      return readWith({ extraction, keep }).structure.mock?.sections.map((section) => section.name);
    };

    expect(parts("written", keepsUnnamedPart)).toStrictEqual(["Linguagens", "Matemática"]);

    expect(
      parts("written", (id) => keepsUnnamedPart(id) && id !== "mock.totalQuestions"),
    ).toStrictEqual([]);

    expect(parts("listening", keepsUnnamedPart)).toStrictEqual([]);
  });

  it("keeps the language the exam tests as a code, only when its claim was kept", () => {
    const passage = "PTE Academic is a computer-based academic English test for study or work.";
    const documents = [{ sourceId: "pte", text: `What is PTE Academic? ${passage}` }];

    const read = ({ keep = true, language }: { keep?: boolean; language: string }) => {
      const extraction = blueprintExtraction({
        testedLanguage: { document: 1, language, passage },
      });

      const facts = listBlueprintFacts({ documents, extraction });
      const ids = facts.map((fact) => fact.id);

      const content = toBlueprintContent({
        documents,
        extraction,
        facts,
        noticeUrl: null,
        sourceHash: "hash",
        supportedIds: keep ? ids : ids.filter((id) => id !== "testedLanguage"),
      });

      return { claim: facts.find((fact) => fact.id === "testedLanguage"), content };
    };

    const kept = read({ language: "en-GB" });

    expect(kept.claim?.statement).toBe("The exam tests candidates' command of English");

    expect(kept.content.structure.testedLanguage).toStrictEqual({
      citation: { passage, sourceId: "pte" },
      language: "en",
    });

    expect(read({ keep: false, language: "en" }).content.structure.testedLanguage).toBeNull();

    const named = read({ language: "English" });

    expect(named.claim).toBeUndefined();
    expect(named.content.structure.testedLanguage).toBeNull();
    expect(readWith({ keep: () => true }).structure.testedLanguage).toBeNull();
  });

  it("works out each format's share from the counts the check kept", () => {
    const base = blueprintExtraction();
    const [first] = base.formats;

    const extraction = {
      ...base,
      formats: first
        ? [
            { ...first, count: perSubject(20) },
            { ...first, count: perSubject(5), kind: "numeric" as const },
          ]
        : [],
    };

    const shares = (keep: (id: string) => boolean) =>
      readWith({ extraction, keep }).structure.formats.map((format) => format.share);

    expect(shares(() => true)).toStrictEqual([0.8, 0.2]);

    expect(shares((id) => id !== "formats.1.count")).toStrictEqual([undefined, undefined]);
  });

  it("drops a scale conversion that leaves the scale, and a review in a section that moves freely", () => {
    const base = blueprintExtraction();

    const extraction = {
      ...base,
      mock: base.mock && {
        ...base.mock,
        scoring: {
          ...base.mock.scoring,
          method: "scaled" as const,
          scale: {
            fromPercent: { base: 700, perPercent: 10 },
            max: 1300,
            min: 700,
            name: null,
            passScore: 1500,
            step: null,
          },
        },
        sections: base.mock.sections.map((section) => ({
          ...section,
          navigation: { answerChanges: 3, forwardOnly: false, itemSeconds: 0, mustAnswer: true },
        })),
      },
    };

    const mock = readWith({ extraction, keep: () => true }).structure.mock;

    expect(mock?.scoring.scale).toStrictEqual({
      fromPercent: null,
      max: 1300,
      min: 700,
      name: null,
      passScore: null,
      step: null,
    });

    expect(mock?.sections[0]?.navigation).toStrictEqual({
      answerChanges: null,
      forwardOnly: false,
      itemSeconds: null,
      mustAnswer: true,
    });
  });

  it("stores a section given in equal modules as its modules, so each keeps its own clock", () => {
    const base = blueprintExtraction();
    const [first, second] = base.mock?.sections ?? [];

    const extraction = {
      ...base,
      formats: base.formats.map((format) => ({ ...format, sections: ["Linguagens"] })),
      mock: base.mock && {
        ...base.mock,
        sections: [
          first && { ...first, breakAfterMinutes: 10, modules: 3 },
          second && { ...second, modules: 2 },
        ].filter((section) => section !== undefined),
      },
    };

    const { formats, mock } = readWith({ extraction, keep: () => true }).structure;
    const sections = mock?.sections ?? [];

    // A format asked in the section stays tied to its modules, never to the whole exam.
    expect(formats[0]?.sections).toStrictEqual([
      "Linguagens, module 1",
      "Linguagens, module 2",
      "Linguagens, module 3",
    ]);

    expect(
      sections.map(({ breakAfterMinutes, minutes, name, questions }) => [
        name,
        questions,
        minutes,
        breakAfterMinutes ?? null,
      ]),
    ).toStrictEqual([
      ["Linguagens, module 1", 15, 110, null],
      ["Linguagens, module 2", 15, 110, null],
      ["Linguagens, module 3", 15, 110, 10],
      // 45 questions don't split in two, so no module count is made up.
      ["Matemática", 45, null, null],
    ]);
  });

  it("keeps the notice's penalty for a wrong answer only when its numbers state it", () => {
    const base = blueprintExtraction();

    const mock = base.mock && {
      ...base.mock,
      scoring: {
        ...base.mock.scoring,
        description: "+4 por acerto e -1 por erro",
        method: "wrongCancelsRight" as const,
        wrongPenalty: 0.25,
      },
    };

    const extraction = { ...base, mock };

    expect(readWith({ extraction, keep: () => true }).structure.mock?.scoring).toStrictEqual({
      description: "+4 por acerto e -1 por erro",
      method: "wrongCancelsRight",
      wrongPenalty: 0.25,
    });

    const unstated = readWith({ extraction, keep: (id) => id !== "mock.scoring.wrongPenalty" });

    expect(unstated.structure.mock?.scoring).toStrictEqual({
      description: "+4 por acerto e -1 por erro",
      method: "wrongCancelsRight",
    });

    const methodRejected = readWith({ extraction, keep: (id) => id !== "mock.scoring" });

    expect(methodRejected.structure.mock?.scoring).toMatchObject({
      method: "wrongCancelsRight",
      wrongPenalty: 0.25,
    });
  });

  it("keeps a mock whose scoring wasn't kept with the scoring unknown, and none without conditions", () => {
    const unscored = readWith({ keep: (id) => !id.startsWith("mock.scoring") });

    expect(unscored.structure.mock).toMatchObject({
      scoring: { description: "", method: "other" },
      sections: [{ name: "Linguagens" }, { name: "Matemática" }],
    });

    const empty = readWith({
      keep: (id) => !id.startsWith("mock.") || id.endsWith(".day") || id === "mock.sections.0",
    });

    expect(empty.structure.mock).toBeNull();
  });

  it("keeps a mock whose only confirmed condition is a detail of its scoring", () => {
    const extraction = blueprintExtraction();
    const scale = { fromPercent: null, max: 1000, min: 0, name: null, passScore: null, step: null };

    const content = readWith({
      extraction: {
        ...extraction,
        mock: { ...extraction.mock!, scoring: { ...extraction.mock!.scoring, scale } },
      },
      keep: (id) => !id.startsWith("mock.") || id === "mock.scoring.scale",
    });

    expect(content.structure.mock?.scoring).toMatchObject({
      method: "other",
      scale: { max: 1000, min: 0 },
    });
  });

  it("puts subjects in a group the check confirmed for one of them, with short names and topic lines", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;

    const extraction = blueprintExtraction({
      subjects: [
        {
          ...languages!,
          group: "1º dia",
          topics: [
            "Língua Portuguesa.",
            "Língua Portuguesa",
            "Literatura;",
            "a) Artes. Disponível em: <https://example.com/lista/12>",
            "b) Lei nº 9.099 (artigos 3º ao 19) e",
          ],
        },
        { ...math!, group: "1º dia", passages: languages!.passages },
        {
          ...math!,
          group: "2º dia",
          name: "Ciências da Natureza e suas Tecnologias",
          passages: languages!.passages,
          shortName: " Natureza ",
        },
      ],
    });

    const content = readWith({ extraction, keep: (id) => id !== "subjects.1.group" });

    expect(
      content.structure.subjects.map(({ group, name, shortName, topics }) => ({
        group,
        name,
        shortName,
        topics,
      })),
    ).toStrictEqual([
      {
        group: "1º dia",
        name: "Linguagens",
        shortName: null,
        topics: ["Língua Portuguesa", "Literatura", "Artes", "Lei nº 9.099 (artigos 3º ao 19)"],
      },
      { group: "1º dia", name: "Matemática", shortName: null, topics: [] },
      {
        group: "2º dia",
        name: "Ciências da Natureza e suas Tecnologias",
        shortName: "Natureza",
        topics: [],
      },
    ]);

    const unconfirmed = readWith({ extraction, keep: (id) => !id.endsWith(".group") });

    expect(unconfirmed.structure.subjects.map((subject) => subject.group)).toStrictEqual([
      null,
      null,
      null,
    ]);
  });

  it("keeps every option of a choice the check confirmed for one of them, and only a part of a kept subject", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;

    const option = (name: string) => ({
      ...languages!,
      choiceGroup: "Língua Estrangeira",
      name,
      partOf: "Linguagens",
      questions: null,
      shortName: name,
      topics: [],
      weight: null,
    });

    const extraction = blueprintExtraction({
      subjects: [
        languages!,
        option("Língua Inglesa"),
        option("Língua Espanhola"),
        { ...option("Língua Francesa"), choiceGroup: null, partOf: "Línguas" },
        { ...math!, passages: languages!.passages },
      ],
    });

    const choices = (keep: (id: string) => boolean) =>
      readWith({ extraction, keep }).structure.subjects.map(({ choiceGroup, name, partOf }) => ({
        choiceGroup: choiceGroup ?? null,
        name,
        partOf: partOf ?? null,
      }));

    expect(choices(() => true)).toStrictEqual([
      { choiceGroup: null, name: "Linguagens", partOf: null },
      { choiceGroup: "Língua Estrangeira", name: "Língua Inglesa", partOf: "Linguagens" },
      { choiceGroup: "Língua Estrangeira", name: "Língua Espanhola", partOf: "Linguagens" },
      { choiceGroup: null, name: "Língua Francesa", partOf: null },
      { choiceGroup: null, name: "Matemática", partOf: null },
    ]);

    expect(
      choices((id) => id !== "subjects.2.choiceGroup").map((subject) => subject.choiceGroup),
    ).toStrictEqual([null, "Língua Estrangeira", "Língua Estrangeira", null, null]);

    expect(
      choices((id) => !id.endsWith(".choiceGroup")).map((subject) => subject.choiceGroup),
    ).toStrictEqual([null, null, null, null, null]);
  });

  it("keeps the range of electives candidates choose from, claimed as a range", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;
    const passages = languages!.passages;
    const electives = ["Biologia", "Chemia", "Fizyka", "Geografia"];

    const extraction = blueprintExtraction({
      choiceGroups: [{ fewest: 1, fixedPicks: [], name: "Dodatkowe", passages, take: 3 }],
      subjects: [
        languages!,
        ...electives.map((name) => ({ ...math!, choiceGroup: "Dodatkowe", name, passages })),
      ],
    });

    const claim = listBlueprintFacts({ documents: DOCUMENTS, extraction }).find(
      (fact) => fact.id === "choiceGroups.0",
    );

    expect(claim?.statement).toBe('Each candidate takes from 1 to 3 of the options of "Dodatkowe"');

    expect(readWith({ extraction, keep: () => true }).structure.choiceGroups).toStrictEqual([
      { fewest: 1, name: "Dodatkowe", take: 3 },
    ]);

    const lone = blueprintExtraction({
      ...extraction,
      choiceGroups: [
        {
          fewest: 1,
          fixedPicks: [{ options: ["Biologia"], passages }],
          name: "Dodatkowe",
          passages,
          take: 2,
        },
      ],
    });

    expect(readWith({ extraction: lone, keep: () => true }).structure.choiceGroups).toStrictEqual([
      { fixedPicks: [["Biologia"]], name: "Dodatkowe", take: 2 },
    ]);
  });

  it("keeps electives candidates may take any of, or none, claimed without a count", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;
    const passages = languages!.passages;
    const electives = ["Biologia", "Chemia", "Fizyka", "Geografia"];

    const extraction = blueprintExtraction({
      choiceGroups: [{ fewest: 0, fixedPicks: [], name: "Dodatkowe", passages, take: 4 }],
      subjects: [
        languages!,
        ...electives.map((name) => ({ ...math!, choiceGroup: "Dodatkowe", name, passages })),
      ],
    });

    const claim = listBlueprintFacts({ documents: DOCUMENTS, extraction }).find(
      (fact) => fact.id === "choiceGroups.0",
    );

    expect(claim?.statement).toBe(
      'Candidates choose which of the options of "Dodatkowe" they take, if any',
    );

    expect(readWith({ extraction, keep: () => true }).structure.choiceGroups).toStrictEqual([
      { fewest: 0, name: "Dodatkowe", take: 4 },
    ]);
  });

  it("keeps how many options candidates take only when its claim was kept and the choice is real, with every option", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;
    const passages = languages!.passages;

    const option = (name: string) => ({
      ...math!,
      choiceGroup: "Módulos",
      name,
      passages,
      questions: 24,
    });

    const read = ({
      keep = () => true,
      modules,
    }: {
      keep?: (id: string) => boolean;
      modules: string[];
    }) =>
      readWith({
        extraction: blueprintExtraction({
          choiceGroups: [{ fewest: null, fixedPicks: [], name: "Módulos", passages, take: 2 }],
          subjects: [languages!, ...modules.map((name) => option(name))],
        }),
        keep,
      }).structure;

    const three = ["Biología", "Química", "Derecho"];

    expect(read({ modules: three }).choiceGroups).toStrictEqual([{ name: "Módulos", take: 2 }]);

    expect(
      read({ keep: (id) => id !== "choiceGroups.0", modules: three }).choiceGroups,
    ).toBeUndefined();

    const dropped = (keep: (id: string) => boolean) =>
      read({ keep, modules: three }).subjects.map((subject) => subject.choiceGroup ?? null);

    expect(dropped((id) => id !== "subjects.2.choiceGroup")).toStrictEqual([
      null,
      "Módulos",
      "Módulos",
      "Módulos",
    ]);

    expect(
      dropped((id) => id !== "subjects.2.choiceGroup" && id !== "choiceGroups.0"),
    ).toStrictEqual([null, "Módulos", null, "Módulos"]);

    const two = read({ modules: ["Biología", "Química"] });

    expect(two.choiceGroups).toBeUndefined();

    expect(two.subjects.map((subject) => subject.choiceGroup ?? null)).toStrictEqual([
      null,
      null,
      null,
    ]);
  });

  it("keeps a pick taken only whole when its claim was kept and it names the choice's options", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;
    const passages = languages!.passages;
    const modules = ["Biología", "Premedicina", "Experimentales", "Sociales", "Derecho"];

    const read = ({
      fixedPicks,
      keep = () => true,
    }: {
      fixedPicks: string[][];
      keep?: (id: string) => boolean;
    }) =>
      readWith({
        extraction: blueprintExtraction({
          choiceGroups: [
            {
              fewest: null,
              fixedPicks: fixedPicks.map((options) => ({ options, passages })),
              name: "Módulos",
              passages,
              take: 2,
            },
          ],
          subjects: [
            languages!,
            ...modules.map((name) => ({ ...math!, choiceGroup: "Módulos", name, passages })),
          ],
        }),
        keep,
      }).structure.choiceGroups;

    const stated = [["Premedicina"], ["Sociales", "Experimentales"]];

    expect(read({ fixedPicks: stated })).toStrictEqual([
      { fixedPicks: [["Premedicina"], ["Experimentales", "Sociales"]], name: "Módulos", take: 2 },
    ]);

    expect(
      read({ fixedPicks: stated, keep: (id) => id !== "choiceGroups.0.fixedPicks.1" }),
    ).toStrictEqual([{ fixedPicks: [["Premedicina"]], name: "Módulos", take: 2 }]);

    expect(read({ fixedPicks: [["Premedicina", "Medicina"]] })).toStrictEqual([
      { name: "Módulos", take: 2 },
    ]);
  });

  it("keeps the exam's start time and the notice's time zone, and drops malformed ones", () => {
    const valid = readWith({ keep: () => true });

    expect(valid.edition.dates[0]?.startTime).toBe("13:30");
    expect(valid.edition.timeZone).toBe("America/Sao_Paulo");

    const invalid = readWith({
      extraction: blueprintExtraction({
        edition: {
          oneDatePerCandidate: false,
          passages: [],
          questionCount: null,
          timeZone: "Brasília",
          year: null,
        },
      }),
      keep: () => true,
    });

    expect(invalid.edition.timeZone).toBeNull();
  });

  it("isn't usable when nothing about the exam's content or conditions survived", () => {
    const content = readWith({ keep: (id) => id === "dates.0" });

    expect(isUsableBlueprint({ content, shared: false })).toBe(false);
  });

  it("shares only an exam's own documents: subjects alone may come from a curriculum", () => {
    const subjectsOnly = readWith({ keep: (id) => /^subjects\.\d+$/u.test(id) });
    const withDay = readWith({ keep: (id) => /^subjects\.\d+$/u.test(id) || id === "dates.0" });

    expect(isUsableBlueprint({ content: subjectsOnly, shared: true })).toBe(false);
    expect(isUsableBlueprint({ content: subjectsOnly, shared: false })).toBe(true);
    expect(isUsableBlueprint({ content: withDay, shared: true })).toBe(true);
  });

  it("shares subjects whose choice the exam's documents state, such as its elective papers", () => {
    const base = blueprintExtraction();
    const [languages, math] = base.subjects;
    const passages = languages!.passages;

    const extraction = blueprintExtraction({
      choiceGroups: [{ fewest: 0, fixedPicks: [], name: "Electives", passages, take: 2 }],
      subjects: [
        { ...languages!, questions: null, weight: null },
        ...["Biology", "Physics"].map((name) => ({
          ...math!,
          choiceGroup: "Electives",
          name,
          passages,
          questions: null,
          weight: null,
        })),
      ],
    });

    const content = readWith({
      extraction,
      keep: (id) => /^subjects\.\d+(?:\.choiceGroup)?$/u.test(id) || id === "choiceGroups.0",
    });

    expect(isUsableBlueprint({ content, shared: true })).toBe(true);
  });

  it("takes the exam's questions from its formats' counts when the check drops the total", () => {
    const content = readNewsPage({ keep: (id) => id !== "edition.questionCount" });

    expect(content.edition.questionCount).toBe(70);
    expect(content.edition.citations).toStrictEqual([{ passage: NEWS_TOTAL, sourceId: "news" }]);

    const uncounted = readNewsPage({
      keep: (id) => !id.startsWith("edition") && !id.endsWith(".count"),
    });

    expect(uncounted.edition.questionCount).toBeNull();
  });

  it("doesn't share a reading that has the objective test's questions but only its essay as a subject", () => {
    const newsOnly = readNewsPage();

    const withSubject = readNewsPage({
      subjects: [{ name: "Língua Portuguesa", passage: NEWS_TOTAL, questions: 16 }],
    });

    expect(isUsableBlueprint({ content: newsOnly, shared: true })).toBe(false);
    expect(isUsableBlueprint({ content: newsOnly, shared: false })).toBe(true);
    expect(isUsableBlueprint({ content: withSubject, shared: true })).toBe(true);
  });

  it.each(["Prova Objetiva", "Multiple-choice test", "Prueba de opción múltiple (P1)"])(
    "doesn't share a reading whose only question subject is %s, which says nothing it asks",
    (name) => {
      const content = readNewsPage({ subjects: [{ name, passage: NEWS_TOTAL, questions: 70 }] });

      expect(isUsableBlueprint({ content, shared: true })).toBe(false);
    },
  );

  it("doesn't share a news article's reading, whose subjects are the test and the jobs announced", () => {
    const content = readNewsPage({
      subjects: [
        { name: "Prova Objetiva", passage: NEWS_TOTAL, questions: 70 },
        { name: "Oficial", passage: NEWS_TOTAL, questions: null },
        { name: "Escrevente", passage: NEWS_TOTAL, questions: null },
      ],
    });

    const withoutTopics = content.structure.subjects.map((subject) => ({
      ...subject,
      topics: [] as string[],
    }));

    const read = (subjects: typeof withoutTopics) =>
      isUsableBlueprint({
        content: { ...content, structure: { ...content.structure, subjects } },
        shared: true,
      });

    expect(withoutTopics.map((subject) => subject.name)).toContain("Escrevente");
    expect(read(withoutTopics)).toBe(false);

    expect(
      read(
        withoutTopics.map((subject) =>
          subject.name === "Escrevente" ? { ...subject, topics: ["Crase"] } : subject,
        ),
      ),
    ).toBe(true);
  });
});

describe("a learner's own material", () => {
  const NOTES =
    "# Cinemática - MUV\n\nVelocidade média: $v_m = \\Delta s / \\Delta t$\n\nProva com 10 questões";

  const subject = blueprintExtraction().subjects[0]!;

  const extraction = blueprintExtraction({
    dates: [],
    formats: [],
    mock: null,
    reusePolicy: { document: null, passage: null, pastQuestions: "unknown" },
    rules: [],
    subjects: [
      {
        ...subject,
        name: "Cinemática - MUV",
        passages: [
          { document: 1, passage: "# Cinemática - MUV" },
          { document: 1, passage: "Prova com 10 questões" },
        ],
        questions: 10,
        shortName: "Cinemática",
        topics: ["Velocidade média"],
        weight: null,
      },
      { ...subject, name: "Dinâmica", passages: [{ document: 1, passage: "# Dinâmica" }] },
      {
        ...subject,
        name: "Medieval History",
        passages: [{ document: 1, passage: "# Cinemática - MUV" }],
        questions: null,
        weight: null,
      },
      {
        ...subject,
        name: "Física",
        passages: [{ document: 1, passage: "# Cinemática - MUV" }],
        questions: null,
        topics: ["Velocidade média"],
        weight: null,
      },
    ],
  });

  function read({
    documents = [{ sourceId: "notes", text: NOTES }],
    material,
    reading = extraction,
    supportedIds,
  }: {
    documents?: typeof DOCUMENTS;
    material: boolean;
    reading?: typeof extraction;
    supportedIds: string[];
  }) {
    const facts = listBlueprintFacts({ documents, extraction: reading, material });

    const content = toBlueprintContent({
      documents,
      extraction: reading,
      facts,
      noticeUrl: null,
      sourceHash: "hash",
      supportedIds,
    });

    const checks = toCitedFacts(facts);
    return { checked: checks.map((fact) => fact.id), checks, content };
  }

  it("plans from the topics in the notes even when the first quote is the file name", () => {
    const name = "Gas laws notes";
    const line = "Boyle's law: P1V1 = P2V2 (constant T)";
    const passages = [name, line].map((passage) => ({ document: 1, passage }));

    const gas = {
      ...subject,
      name,
      passages,
      questions: null,
      shortName: name,
      topics: ["Boyle's law"],
      weight: null,
    };

    const { checked, content } = read({
      documents: [{ sourceId: "notes", text: line }],
      material: true,
      reading: { ...extraction, subjects: [gas] },
      supportedIds: [],
    });

    expect(isUsableBlueprint({ content, shared: false })).toBe(true);

    expect(content.structure.subjects).toMatchObject([
      { citation: { passage: line, sourceId: "notes" }, topics: ["Boyle's law"] },
    ]);

    expect(checked).toStrictEqual([]);
  });

  it("settles a subject only from documents with a matched quote, and keeps topics any document states", () => {
    const passages = [
      { document: 1, passage: "Astronomy notes" },
      { document: 2, passage: "Class on Friday" },
    ];

    const topic = "Orbital motion";

    const astronomy = {
      ...subject,
      name: "Astronomy",
      passages,
      questions: null,
      topics: [topic],
      weight: null,
    };

    const input = {
      documents: [
        { sourceId: "notes", text: topic },
        { sourceId: "schedule", text: "Class on Friday" },
      ],
      reading: { ...extraction, subjects: [astronomy] },
    };

    const { checks, content } = read({ ...input, material: true, supportedIds: [] });

    expect(checks).toMatchObject([{ id: "subjects.0", passage: "Class on Friday" }]);
    expect(content.structure.subjects).toStrictEqual([]);

    const notice = read({ ...input, material: false, supportedIds: ["subjects.0"] });

    expect(notice.content.structure.subjects).toMatchObject([{ topics: [topic] }]);
  });

  it("keeps a subject its passage names or whose topics the notes state without asking the check, which still judges the exam's details", () => {
    const { checked, content } = read({ material: true, supportedIds: [] });

    expect(checked).toStrictEqual(["subjects.0.questions", "subjects.2"]);

    expect(content.structure.subjects.map((item) => [item.name, item.questions])).toStrictEqual([
      ["Cinemática - MUV", null],
      ["Física", null],
    ]);

    expect(isUsableBlueprint({ content, shared: false })).toBe(true);
  });

  it("leaves an exam notice's subjects to the check", () => {
    const { checked, content } = read({ material: false, supportedIds: [] });

    expect(checked).toStrictEqual([
      "subjects.0",
      "subjects.0.questions",
      "subjects.2",
      "subjects.3",
    ]);

    expect(content.structure.subjects).toStrictEqual([]);
  });
});

describe(toReusePolicy, () => {
  it("stores the organizer's own terms when their passage was checked", () => {
    const extraction = blueprintExtraction();
    const facts = listBlueprintFacts({ documents: DOCUMENTS, extraction });

    expect(toReusePolicy({ extraction, facts, supportedIds: ["reusePolicy"] })).toStrictEqual({
      policy: {
        basis: "É permitida a reprodução das questões desde que citada a fonte.",
        honorTakedowns: true,
        pastQuestions: "allowedWithCitation",
        termsUrl: null,
      },
      sourceId: "notice",
    });

    expect(toReusePolicy({ extraction, facts, supportedIds: [] })).toBeNull();
  });
});

describe("an official raw score conversion", () => {
  const heading = "Physics 2027. Grade 2 to 5. Grade 3 passes.";
  const rows = "Raw points to grade: 0–2 = 2, 3–4 = 3, 5–6 = 4, 7 = 5.";
  const passages = [heading, rows].map((passage) => ({ document: 1, passage }));
  const scores = [2, 2, 2, 3, 3, 4, 4, 5];

  function read({
    official = true,
    scaleSupported = true,
    supported = true,
    text = rows,
    values = scores,
    year = 2027,
  } = {}) {
    const base = blueprintExtraction();
    const mock = base.mock!;
    const documents = [{ official, sourceId: "chart", text: `${heading}\n${text}` }];

    const scale = {
      fromPercent: null,
      max: 5,
      min: 2,
      name: null,
      passScore: 3,
      step: 1,
      table: { passages, rawMax: 7, scores: values, year },
    };

    const extraction = blueprintExtraction({
      edition: { ...base.edition, passages: passages.slice(0, 1), year: 2027 },
      mock: {
        ...mock,
        passages: passages.slice(0, 1),
        scoring: { ...mock.scoring, method: "scaled", scale },
      },
    });

    const facts = listBlueprintFacts({ documents, exam: "Physics", extraction });

    const supportedIds = toCitedFacts(facts)
      .map(({ id }) => id)
      .filter((id) => scaleSupported || id !== "mock.scoring.scale")
      .filter((id) => supported || !id.endsWith(".table"));

    return toBlueprintContent({
      documents,
      extraction,
      facts,
      noticeUrl: null,
      sourceHash: "hash",
      supportedIds,
    }).structure.mock?.scoring.scale;
  }

  it("keeps the chart's own citations and every grade band", () => {
    expect(read()?.table).toStrictEqual({
      citations: [heading, rows].map((passage) => ({ passage, sourceId: "chart" })),
      scores,
      year: 2027,
    });
  });

  it("keeps the checked chart even if the exam instructions do not confirm the passing score", () => {
    expect(read({ scaleSupported: false })).toMatchObject({
      max: 5,
      min: 2,
      passScore: null,
      step: null,
      table: { scores },
    });

    expect(read({ scaleSupported: false, supported: false })).toBeUndefined();
    expect(read({ scaleSupported: false, values: [...scores.slice(0, -1), 4] })).toBeUndefined();
  });

  it("keeps the passing score without a stale, incomplete, decreasing, out-of-scale or unverified chart", () => {
    for (const input of [
      { year: 2026 },
      { values: scores.slice(1) },
      { values: [2, 2, 3, 2, 3, 4, 4, 5] },
      { values: [...scores.slice(0, -1), 6] },
      { official: false },
      { text: "" },
      { supported: false },
    ]) {
      const scale = read(input);

      expect(scale?.passScore).toBe(3);
      expect(scale?.table).toBeUndefined();
    }
  });
});
