import { describe, expect, it } from "vitest";
import { buildSyllabus } from "./build-syllabus";
import {
  type NoticeSubject,
  type SyllabusInput,
  type SyllabusItem,
  type SyllabusSkill,
} from "./syllabus-input";
import { getSkillSubjects, matchWrittenParts } from "./syllabus-subjects";

const PT = "Língua Portuguesa";

const CONSTITUTIONAL =
  "Noções de Direito Constitucional e de Regimento Interno da Câmara dos Deputados";

const PROCESS = "Processo Legislativo e Regimento Interno da Câmara dos Deputados";

const EMPTY_INPUT = {
  areaCourses: new Map(),
  chapterTitles: new Map(),
  knownSkillIds: new Set<string>(),
  notice: null,
  pastBasicsSkillIds: new Set<string>(),
  skippedAreas: [],
};

const EMPTY_NOTICE = {
  courseWeights: null,
  fromMaterial: false,
  passMarks: null,
  questionsSource: null,
  url: null,
};

function lesson(
  attrs: Partial<SyllabusItem> & Pick<SyllabusItem, "chapterId" | "skillId">,
): SyllabusItem {
  return {
    id: crypto.randomUUID(),
    kind: "lesson",
    lessonId: `lesson-${attrs.skillId}-${attrs.chapterId}`,
    status: "todo",
    titleSnapshot: "A lesson",
    ...attrs,
  };
}

const notice: SyllabusInput["notice"] = {
  ...EMPTY_NOTICE,
  subjects: [
    {
      group: "Conhecimentos básicos (P1)",
      name: PT,
      questions: 30,
      share: 0.5,
      shortName: null,
      topics: ["Ortografia", "Coesão textual", "Tempos verbais"],
      writtenSections: [],
      writtenTasks: [],
    },
    {
      group: "Conhecimentos básicos (P1)",
      name: CONSTITUTIONAL,
      questions: 20,
      share: 0.3,
      shortName: null,
      topics: ["Princípios fundamentais", "Regimento Interno da Câmara dos Deputados"],
      writtenSections: [],
      writtenTasks: [],
    },
    {
      group: "Conhecimentos específicos (P2)",
      name: PROCESS,
      questions: 10,
      share: 0.2,
      shortName: null,
      topics: ["Procedimento legislativo", "Regimento Interno da Câmara dos Deputados"],
      writtenSections: [],
      writtenTasks: [],
    },
  ],
  url: "https://example.com/edital.pdf",
};

const DISCURSIVE = {
  group: "Prova discursiva (P3)",
  name: "Prova discursiva",
  questions: null,
  share: null,
  shortName: null,
  topics: ["Questões discursivas sobre os conhecimentos específicos"],
  writtenSections: [],
  writtenTasks: [],
};

function oldGraphInput(): SyllabusInput {
  return {
    ...EMPTY_INPUT,
    areaCourses: new Map([
      [
        "Direito Constitucional",
        { imageUrl: "https://img/dc.webp", title: "Direito Constitucional" },
      ],
      [PT, { imageUrl: null, title: PT }],
    ]),
    chapterTitles: new Map([
      ["ch-ortho", "Grafia e acentuação"],
      ["ch-const", "A Constituição de 1988"],
      ["ch-process", "Espécies de proposições"],
    ]),
    items: [
      lesson({ chapterId: "ch-ortho", skillId: "s-ortho", status: "done" }),
      lesson({ chapterId: "ch-const", skillId: "s-const" }),
      lesson({ chapterId: "ch-ortho", skillId: "s-ortho" }),
      lesson({ chapterId: "ch-process", skillId: "s-process" }),
      lesson({
        chapterId: null,
        lessonId: null,
        skillId: "s-strategy",
        titleSnapshot: "Estratégia",
      }),
    ],
    notice,
    skills: [
      { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: [] },
      {
        area: "Direito Constitucional",
        name: "Situar a Constituição",
        skillId: "s-const",
        topics: [],
      },
      {
        area: "Processo Legislativo e Regimentos Parlamentares",
        name: "Classificar proposições",
        skillId: "s-process",
        topics: [],
      },
      {
        area: "Estratégia de prova",
        name: "Gerenciar o tempo da prova",
        skillId: "s-strategy",
        topics: [],
      },
    ],
  };
}

function oldGraphInputWith({
  skill,
  subject,
}: {
  skill: SyllabusSkill;
  subject: NoticeSubject;
}): SyllabusInput {
  const input = oldGraphInput();

  return {
    ...input,
    notice: input.notice && { ...input.notice, subjects: [...input.notice.subjects, subject] },
    skills: [...input.skills, skill],
  };
}

function ethicsProgress(status: SyllabusItem["status"]) {
  return buildSyllabus({
    ...EMPTY_INPUT,
    items: [
      lesson({ chapterId: "ch-ethics", lessonId: "ethics-1", skillId: "s-ethics", status: "done" }),
      lesson({ chapterId: null, lessonId: null, lessons: 24, skillId: "s-statute", status }),
    ],
    skills: [
      { area: "Ética", name: "Aplicar o Código de Ética", skillId: "s-ethics", topics: [] },
      { area: "Ética", name: "Aplicar o Estatuto", skillId: "s-statute", topics: [] },
    ],
  }).subjects.map((subject) => [subject.lessonsDone, subject.lessonsKnown, subject.lessonsTotal]);
}

/** The notice with its three subjects counting for `shares` of the score. */
function weighed(shares: readonly (number | null)[]) {
  return buildSyllabus({
    ...oldGraphInput(),
    notice: notice && {
      ...notice,
      subjects: notice.subjects.map((subject, index) => ({
        ...subject,
        share: shares[index] ?? null,
      })),
    },
  });
}

function noticeNames({ subjects }: ReturnType<typeof buildSyllabus>) {
  return subjects.filter((subject) => subject.source === "notice").map((subject) => subject.name);
}

describe(buildSyllabus, () => {
  it("leads with the subject that counts most and its part, once the notice weighs every subject, and only then says what each is worth", () => {
    const stated = weighed([0.25, 0.35, 0.4]);
    const partly = weighed([0.1, 0.3, null]);

    expect(stated.worthKnown).toBe(true);
    expect(noticeNames(stated)).toStrictEqual([PROCESS, CONSTITUTIONAL, PT]);
    expect(partly.worthKnown).toBe(false);
    expect(noticeNames(partly)).toStrictEqual([PT, CONSTITUTIONAL, PROCESS]);
  });

  it("shows an old plan by the notice's subjects, its topics without a status, and its extra areas after", () => {
    const syllabus = buildSyllabus(oldGraphInput());

    expect(syllabus).toMatchObject({
      kind: "notice",
      noticeUrl: "https://example.com/edital.pdf",
      topicCount: 7,
      topicsMapped: false,
    });

    expect(
      syllabus.subjects.map((subject) => [
        subject.key,
        subject.source,
        subject.areas,
        subject.group,
      ]),
    ).toStrictEqual([
      ["lingua-portuguesa", "notice", [PT], "Conhecimentos básicos (P1)"],
      [
        "nocoes-de-direito-constitucional-e-de-regimento",
        "notice",
        ["Direito Constitucional"],
        "Conhecimentos básicos (P1)",
      ],
      [
        "processo-legislativo-e-regimento-interno-da",
        "notice",
        ["Processo Legislativo e Regimentos Parlamentares"],
        "Conhecimentos específicos (P2)",
      ],
      ["estrategia-de-prova", "plan", ["Estratégia de prova"], null],
    ]);

    const [portuguese, constitutional] = syllabus.subjects;

    expect(portuguese).toMatchObject({
      imageUrl: null,
      lessonsDone: 1,
      lessonsTotal: 2,
      notPlannedReason: null,
      share: 0.5,
      shortName: PT,
      topicsStudied: null,
    });

    expect(portuguese?.topics).toStrictEqual(
      ["Ortografia", "Coesão textual", "Tempos verbais"].map((name) => ({
        chapters: [],
        frequency: null,
        heading: null,
        name,
        notPlannedReason: null,
        status: null,
      })),
    );

    expect(portuguese?.chapters).toStrictEqual([
      {
        chapterId: "ch-ortho",
        far: false,
        known: false,
        lessonsDone: 1,
        lessonsTotal: 2,
        plannedLessons: null,
        position: 1,
        skillId: null,
        state: "upcoming",
        title: "Grafia e acentuação",
        writing: false,
      },
    ]);

    expect(constitutional).toMatchObject({
      chapters: [{ chapterId: "ch-const", state: "current", title: "A Constituição de 1988" }],
      imageUrl: "https://img/dc.webp",
      shortName: "Direito Constitucional",
    });

    expect(syllabus.subjects[3]?.chapters).toStrictEqual([
      {
        chapterId: null,
        far: true,
        known: false,
        lessonsDone: 0,
        lessonsTotal: 1,
        plannedLessons: null,
        position: 1,
        skillId: "s-strategy",
        state: "upcoming",
        title: "Gerenciar o tempo da prova",
        writing: true,
      },
    ]);
  });

  it("ticks each topic from the lessons of the skills that teach it, and says why one isn't in the plan", () => {
    const input = oldGraphInput();

    const syllabus = buildSyllabus({
      ...input,
      items: [
        lesson({ chapterId: "ch-ortho", skillId: "s-ortho", status: "done" }),
        lesson({ chapterId: "ch-cohesion", skillId: "s-cohesion", status: "done" }),
        lesson({ chapterId: "ch-cohesion", skillId: "s-cohesion" }),
        lesson({ chapterId: "ch-const", skillId: "s-const" }),
        lesson({ chapterId: "ch-rules", skillId: "s-rules" }),
        lesson({ chapterId: "ch-house", skillId: "s-house" }),
      ],
      skills: [
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: ["Ortografia"] },
        { area: PT, name: "Analisar a coesão", skillId: "s-cohesion", topics: ["coesao textual"] },
        {
          area: PT,
          name: "Interpretar tempos verbais",
          skillId: "s-verbs",
          topics: ["Tempos verbais"],
        },
        {
          area: CONSTITUTIONAL,
          name: "Aplicar os princípios",
          skillId: "s-const",
          topics: ["Princípios fundamentais"],
        },
        {
          area: CONSTITUTIONAL,
          name: "Aplicar o Regimento",
          skillId: "s-rules",
          topics: ["Regimento Interno da Câmara dos Deputados"],
        },
        {
          area: PROCESS,
          name: "Seguir a tramitação na Câmara",
          skillId: "s-house",
          topics: ["Regimento Interno da Câmara dos Deputados"],
        },
      ],
      skippedAreas: [PROCESS],
    });

    expect(syllabus.topicsMapped).toBe(true);

    const [portuguese, constitutional, process] = syllabus.subjects;

    expect(portuguese?.topicsStudied).toBe(1);

    expect(
      portuguese?.topics.map((topic) => [topic.name, topic.status, topic.notPlannedReason]),
    ).toStrictEqual([
      ["Ortografia", "studied", null],
      ["Coesão textual", "inProgress", null],
      ["Tempos verbais", "notPlanned", "missing"],
    ]);

    expect(portuguese?.topics[1]?.chapters.map((chapter) => chapter.chapterId)).toStrictEqual([
      "ch-cohesion",
    ]);

    expect(
      constitutional?.topics.map((topic) => [topic.status, topic.chapters.length]),
    ).toStrictEqual([
      ["toStudy", 1],
      ["toStudy", 1],
    ]);

    expect(constitutional?.topics[1]?.chapters[0]?.chapterId).toBe("ch-rules");

    expect(
      syllabus.subjects.map((subject) =>
        subject.chapters.map((chapter) => [chapter.chapterId, chapter.position]),
      ),
    ).toStrictEqual([
      [
        ["ch-ortho", 1],
        ["ch-cohesion", 2],
      ],
      [
        ["ch-const", 1],
        ["ch-rules", 2],
      ],
      [["ch-house", 1]],
    ]);

    expect(process?.notPlannedReason).toBe("skipped");

    expect(process?.topics.map((topic) => topic.notPlannedReason)).toStrictEqual([
      "skipped",
      "skipped",
    ]);
  });

  it("shows what the learner studied of a subject they took out, with the note that they took it out", () => {
    const syllabus = buildSyllabus({
      ...oldGraphInput(),
      items: [
        lesson({ chapterId: "ch-ortho", skillId: "s-ortho", status: "done" }),
        lesson({ chapterId: "ch-const", skillId: "s-const" }),
      ],
      skills: [
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: ["Ortografia"] },
        {
          area: PT,
          name: "Interpretar tempos verbais",
          skillId: "s-verbs",
          topics: ["Tempos verbais"],
        },
        {
          area: CONSTITUTIONAL,
          name: "Aplicar os princípios",
          skillId: "s-const",
          topics: ["Princípios fundamentais"],
        },
      ],
      skippedAreas: [PT],
    });

    const [portuguese] = syllabus.subjects;

    expect(portuguese?.notPlannedReason).toBe("skipped");

    expect(
      portuguese?.topics.map((topic) => [
        topic.name,
        topic.status,
        topic.notPlannedReason,
        topic.chapters.map((chapter) => chapter.chapterId),
      ]),
    ).toStrictEqual([
      ["Ortografia", "studied", "skipped", ["ch-ortho"]],
      ["Coesão textual", "notPlanned", "skipped", []],
      ["Tempos verbais", "notPlanned", "skipped", []],
    ]);
  });

  it("counts a chapter's own lessons, as its page lists them, and its skill's lessons still being written on their own row", () => {
    const input = oldGraphInput();

    const withStandIn = {
      ...input,
      items: [
        ...input.items,
        lesson({ chapterId: null, lessonId: null, lessons: 4, skillId: "s-ortho" }),
      ],
    };

    const syllabus = buildSyllabus(withStandIn);

    expect(syllabus.subjects[0]?.chapters).toStrictEqual([
      {
        chapterId: "ch-ortho",
        far: false,
        known: false,
        lessonsDone: 1,
        lessonsTotal: 2,
        plannedLessons: null,
        position: 1,
        skillId: null,
        state: "upcoming",
        title: "Grafia e acentuação",
        writing: false,
      },
      {
        chapterId: null,
        far: true,
        known: false,
        lessonsDone: 0,
        lessonsTotal: 4,
        plannedLessons: 4,
        position: 2,
        skillId: "s-ortho",
        state: "upcoming",
        title: "Aplicar a ortografia",
        writing: true,
      },
    ]);

    const unsized = buildSyllabus({
      ...withStandIn,
      items: withStandIn.items.map((item) => (item.lessonId ? item : { ...item, lessons: null })),
    });

    expect(unsized.subjects[0]?.chapters[1]).toMatchObject({
      far: true,
      plannedLessons: null,
      writing: true,
    });
  });

  it("puts the plan's area for part of a written test under the subject whose test asks it", () => {
    const discursive = {
      ...DISCURSIVE,
      writtenTasks: [
        "questões discursivas sobre conhecimentos específicos, de até 20 linhas",
        "peça técnica sobre conhecimentos específicos, de até 50 linhas",
      ],
    };

    const syllabus = buildSyllabus(
      oldGraphInputWith({
        skill: {
          area: "Peça técnica",
          name: "Redigir uma peça técnica",
          skillId: "s-peca",
          topics: [],
        },
        subject: discursive,
      }),
    );

    expect(syllabus.subjects.find((subject) => subject.name === "Prova discursiva")).toMatchObject({
      areas: ["Peça técnica"],
      shortName: "Prova discursiva",
    });

    expect(syllabus.subjects.some((subject) => subject.name === "Peça técnica")).toBe(false);
  });

  it("shows a written test with nothing to study or missing from the plan, and its questions once", () => {
    const part = DISCURSIVE.group;
    const question = "1 (uma) questão discursiva, com 20 a 30 linhas";
    const topics = [...DISCURSIVE.topics, "Questão discursiva"];
    const discursive = { ...DISCURSIVE, topics, writtenSections: [part] };

    const answers = {
      answers: [],
      points: { max: 40, minimum: null, name: part, range: null, standing: null, tasks: [] },
      tasks: [{ count: 1, description: question }],
      trend: [],
    };

    const syllabus = buildSyllabus({
      ...oldGraphInputWith({
        skill: {
          area: discursive.name,
          name: "Responder a questões discursivas",
          skillId: "s-written",
          topics: discursive.topics,
          written: true,
        },
        subject: discursive,
      }),
      writtenPractice: {
        cadence: "finalWeeks",
        finalWeeksFrom: null,
        lessonsBetween: { biweekly: 30, weekly: 15 },
        parts: ["Prova discursiva"],
        subjects: [answers],
      },
    });

    expect(syllabus.subjects.find((subject) => subject.name === discursive.name)).toMatchObject({
      chapters: [],
      notPlannedReason: null,
      topics: [{ name: DISCURSIVE.topics[0], notPlannedReason: null, status: null }],
      topicsStudied: null,
      writtenPart: part,
    });
  });

  it("counts a topic only asked in writing as studied once an answer to its test is graded", () => {
    const input = oldGraphInput();
    const part = "Prova escrita";
    const topic = "Produção de textos";

    const written = {
      area: PT,
      name: "Escrever um resumo",
      skillId: "s-summary",
      topics: [topic],
      written: true,
    };

    const answer = {
      attemptId: crypto.randomUUID(),
      date: "2026-05-04",
      range: null,
      taskKey: "summary",
      title: "Resumo",
    };

    const statusAfter = (answers: (typeof answer)[]) =>
      buildSyllabus({
        ...input,
        notice: notice && {
          ...notice,
          subjects: notice.subjects.map((subject) =>
            subject.name === PT
              ? { ...subject, topics: [...subject.topics, topic], writtenSections: [part] }
              : subject,
          ),
        },
        skills: [...input.skills, written],
        writtenPractice: {
          cadence: "finalWeeks",
          finalWeeksFrom: null,
          lessonsBetween: { biweekly: 30, weekly: 15 },
          parts: [part],
          subjects: [
            {
              answers,
              points: {
                max: 20,
                minimum: null,
                name: part,
                range: null,
                standing: null,
                tasks: [],
              },
              trend: [],
            },
          ],
        },
      })
        .subjects.find(({ name }) => name === PT)
        ?.topics.find(({ name }) => name === topic)?.status;

    expect(statusAfter([])).toBe("toStudy");
    expect(statusAfter([answer])).toBe("studied");
  });

  it("says a notice topic no skill teaches isn't in the plan yet", () => {
    const syllabus = buildSyllabus({
      ...oldGraphInput(),
      skills: [
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: ["Ortografia"] },
        { area: CONSTITUTIONAL, name: "Situar a Constituição", skillId: "s-const", topics: [] },
      ],
    });

    expect(syllabus.subjects[0]?.topics[1]).toMatchObject({
      notPlannedReason: "missing",
      status: "notPlanned",
    });

    expect(syllabus.subjects[2]).toMatchObject({
      areas: [],
      lessonsTotal: 0,
      notPlannedReason: "missing",
    });
  });

  it("reads a notice heading from the items under it, and a topic another subject teaches from that subject's lessons", () => {
    const outlined = {
      ...notice,
      subjects: notice.subjects.map((subject, index) =>
        index === 0
          ? {
              ...subject,
              topics: [
                "1 Grafia",
                "1.1 Ortografia",
                "1.2 Acentuação",
                "2 Coesão textual",
                "3 Tempos verbais",
                "3.1 Presente",
              ],
            }
          : subject,
      ),
    };

    const syllabus = buildSyllabus({
      ...oldGraphInput(),
      notice: outlined,
      skills: [
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: ["1.1 Ortografia"] },
        {
          area: CONSTITUTIONAL,
          name: "Situar a Constituição",
          skillId: "s-const",
          topics: ["Princípios fundamentais", "2 Coesão textual"],
        },
      ],
    });

    const statusOf = (name: string) => {
      const topic = syllabus.subjects[0]?.topics.find((item) => item.name === name);
      return [topic?.status, topic?.notPlannedReason];
    };

    expect(statusOf("1 Grafia")).toStrictEqual(["inProgress", null]);
    expect(statusOf("1.2 Acentuação")).toStrictEqual(["notPlanned", "missing"]);

    expect(statusOf("2 Coesão textual")).toStrictEqual(["toStudy", null]);

    expect(statusOf("3 Tempos verbais")).toStrictEqual(["notPlanned", "missing"]);
  });

  it("matches a plan's topics to a notice read again with its items' numbers", () => {
    const numbered = {
      ...notice,
      subjects: notice.subjects.map((subject, index) =>
        index === 0
          ? { ...subject, topics: ["1 Ortografia", "2.1 Coesão textual", "3 Tempos verbais"] }
          : subject,
      ),
    };

    const syllabus = buildSyllabus({
      ...oldGraphInput(),
      notice: numbered,
      skills: [
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: ["Ortografia"] },
        { area: CONSTITUTIONAL, name: "Situar a Constituição", skillId: "s-const", topics: [] },
      ],
    });

    expect(syllabus.subjects[0]?.topics[0]).toMatchObject({
      name: "1 Ortografia",
      notPlannedReason: null,
      status: "inProgress",
    });
  });

  it("shows the plan's own areas when they don't follow the notice", () => {
    const syllabus = buildSyllabus({
      ...oldGraphInput(),
      items: [lesson({ chapterId: "ch-eco", skillId: "s-eco" })],
      skills: [
        { area: "Ecologia", name: "Cadeias alimentares", skillId: "s-eco", topics: [] },
        { area: "Filosofia", name: "Ética", skillId: "s-phil", topics: [] },
        { area: PT, name: "Aplicar a ortografia", skillId: "s-ortho", topics: [] },
      ],
    });

    expect(syllabus).toMatchObject({
      kind: "modules",
      noticeUrl: null,
      topicCount: 0,
      topicsMapped: false,
    });

    expect(
      syllabus.subjects.map((subject) => [subject.name, subject.source, subject.topics]),
    ).toStrictEqual([
      ["Ecologia", "plan", []],
      ["Filosofia", "plan", []],
      [PT, "plan", []],
    ]);

    expect(syllabus.subjects[1]?.notPlannedReason).toBe("missing");
  });

  it("names what a module out of the plan covers by its skills, in the graph's order, only when it has no chapters", () => {
    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      chapterTitles: new Map([["ch-talk", "Falar de dinheiro"]]),
      items: [
        lesson({ chapterId: "ch-budget", skillId: "s-budget" }),
        lesson({ chapterId: "ch-talk", skillId: "s-talk", status: "done" }),
      ],
      skills: [
        { area: "Orçamento", name: "Montar um orçamento", skillId: "s-budget", topics: [] },
        { area: "Investimentos", name: "Comparar riscos", skillId: "s-risk", topics: [] },
        { area: "Impostos", name: "Declarar impostos", skillId: "s-tax", topics: [] },
        { area: "Investimentos", name: "Ler um extrato", skillId: "s-statement", topics: [] },
        { area: "Comunicação", name: "Conversar sobre dinheiro", skillId: "s-talk", topics: [] },
        { area: "Comunicação", name: "Negociar", skillId: "s-negotiate", topics: [] },
      ],
      skippedAreas: ["Impostos", "Comunicação"],
    });

    expect(
      syllabus.subjects.map((subject) => [subject.name, subject.notPlannedReason, subject.covers]),
    ).toStrictEqual([
      ["Orçamento", null, []],
      ["Investimentos", "missing", ["Comparar riscos", "Ler um extrato"]],
      ["Impostos", "skipped", ["Declarar impostos"]],
      ["Comunicação", "skipped", []],
    ]);
  });

  it("says a subject is out because the learner skipped the basics it's made of", () => {
    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      items: [],
      knownSkillIds: new Set(["s-sums"]),
      skills: [
        { area: "Base math", name: "Fractions", skillId: "s-fractions", topics: [] },
        { area: "Base math", name: "Sums", skillId: "s-sums", topics: [] },
      ],
      skippedBaseIds: new Set(["s-fractions"]),
    });

    expect(syllabus.subjects[0]?.notPlannedReason).toBe("skippedBase");
  });

  it("names a subject by the notice's short name before its areas' and courses' names", () => {
    const shortNames = ["Português", "Direito Constitucional e Regimento", "Processo Legislativo"];
    const subjects = notice?.subjects ?? [];

    const withShortNames: SyllabusInput = {
      ...oldGraphInput(),
      notice: {
        ...EMPTY_NOTICE,
        subjects: subjects.map((subject, index) => ({
          ...subject,
          shortName: shortNames[index] ?? null,
        })),
      },
    };

    expect(
      buildSyllabus(withShortNames).subjects.map((subject) => subject.shortName),
    ).toStrictEqual([
      "Português",
      "Direito Constitucional e Regimento",
      "Processo Legislativo",
      "Estratégia de prova",
    ]);

    expect(getSkillSubjects(withShortNames)).toStrictEqual(
      new Map([
        ["s-ortho", "Português"],
        ["s-const", "Direito Constitucional e Regimento"],
        ["s-process", "Processo Legislativo"],
        ["s-strategy", "Estratégia de prova"],
      ]),
    );
  });

  it("puts an area named by a subject's short name in that subject", () => {
    const ethics =
      "Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB";

    const input: SyllabusInput = {
      ...EMPTY_INPUT,
      chapterTitles: new Map([["ch-fees", "Honorários"]]),
      items: [lesson({ chapterId: "ch-fees", skillId: "s-fees" })],
      notice: {
        ...EMPTY_NOTICE,
        subjects: [
          {
            group: null,
            name: ethics,
            questions: 8,
            share: 0.1,
            shortName: "Ética Profissional",
            topics: [],
            writtenSections: [],
            writtenTasks: [],
          },
        ],
      },
      skills: [
        {
          area: "Ética Profissional",
          name: "Aplicar regras de honorários",
          skillId: "s-fees",
          topics: [],
        },
      ],
    };

    const { subjects } = buildSyllabus(input);

    expect(subjects).toHaveLength(1);

    expect(subjects[0]).toMatchObject({
      areas: ["Ética Profissional"],
      lessonsTotal: 1,
      name: ethics,
      notPlannedReason: null,
      source: "notice",
    });
  });

  it("shows a topic the learner showed they know as known, never as left out", () => {
    const biology = {
      group: null,
      name: "Biologia",
      questions: null,
      share: null,
      shortName: null,
      topics: ["Membrana plasmática", "Organelas", "Teoria celular", "Vírus"],
      writtenSections: [],
      writtenTasks: [],
    };

    const input: SyllabusInput = {
      ...EMPTY_INPUT,
      chapterTitles: new Map([["ch-cell", "A célula"]]),
      items: [
        lesson({ chapterId: "ch-cell", skillId: "s-membrane" }),
        lesson({ chapterId: "ch-cell", skillId: "s-theory", status: "testedOut" }),
      ],
      knownSkillIds: new Set(["s-organelles", "s-theory"]),
      notice: { ...EMPTY_NOTICE, fromMaterial: true, subjects: [biology] },
      skills: [
        {
          area: "Biologia",
          name: "Membrana",
          skillId: "s-membrane",
          topics: ["Membrana plasmática"],
        },
        { area: "Biologia", name: "Organelas", skillId: "s-organelles", topics: ["Organelas"] },
        { area: "Biologia", name: "Teoria", skillId: "s-theory", topics: ["Teoria celular"] },
        { area: "Biologia", name: "Vírus", skillId: "s-virus", topics: ["Vírus"] },
      ],
    };

    const [subject] = buildSyllabus(input).subjects;

    expect(
      subject?.topics.map((topic) => [topic.name, topic.status, topic.notPlannedReason]),
    ).toStrictEqual([
      ["Membrana plasmática", "toStudy", null],
      ["Organelas", "known", null],
      ["Teoria celular", "known", null],
      ["Vírus", "notPlanned", "missing"],
    ]);

    expect(subject).toMatchObject({ topicsKnown: 2, topicsStudied: 0 });
  });

  it("names modules by area in teaching order, and a lesson without a skill by its chapter's area", () => {
    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      chapterTitles: new Map([["ch-research", "Entrevistas com usuários"]]),
      items: [
        lesson({ chapterId: "ch-research", skillId: "s-interview", status: "done" }),
        lesson({ chapterId: "ch-research", skillId: null }),
        lesson({ chapterId: "ch-figma", skillId: "s-figma" }),
      ],
      skills: [
        {
          area: "Pesquisa com usuários",
          name: "Conduzir entrevistas",
          skillId: "s-interview",
          topics: [],
        },
        {
          area: "Prototipação e Figma",
          name: "Prototipar no Figma",
          skillId: "s-figma",
          topics: [],
        },
      ],
    });

    expect(
      syllabus.subjects.map((subject) => [subject.key, subject.lessonsDone, subject.lessonsTotal]),
    ).toStrictEqual([
      ["pesquisa-com-usuarios", 1, 2],
      ["prototipacao-e-figma", 0, 1],
    ]);

    expect(syllabus.subjects[0]?.chapters[0]).toMatchObject({
      lessonsDone: 1,
      lessonsTotal: 2,
      state: "current",
    });
  });

  it("counts an item standing in for a skill's unwritten lessons as the lessons it plans", () => {
    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      items: [
        lesson({ chapterId: "ch-research", skillId: "s-interview", status: "done" }),
        lesson({ chapterId: null, lessonId: null, lessons: 4, skillId: "s-interview" }),
        lesson({ chapterId: null, lessonId: null, lessons: 9, skillId: "s-prototype" }),
      ],
      skills: [
        {
          area: "Pesquisa com usuários",
          name: "Conduzir entrevistas",
          skillId: "s-interview",
          topics: [],
        },
        {
          area: "Prototipação e testes de usabilidade",
          name: "Montar protótipos interativos",
          skillId: "s-prototype",
          topics: [],
        },
      ],
    });

    expect(
      syllabus.subjects.map((subject) => [subject.key, subject.lessonsDone, subject.lessonsTotal]),
    ).toStrictEqual([
      ["pesquisa-com-usuarios", 1, 5],
      ["prototipacao-e-testes-de-usabilidade", 0, 9],
    ]);
  });

  it("counts a tested-out lesson that stands for two skills once", () => {
    const known = lesson({
      chapterId: "ch-pct",
      lessonId: "pct-1",
      skillId: "s-pct",
      status: "testedOut",
    });

    const read = (chartArea: string) =>
      buildSyllabus({
        ...EMPTY_INPUT,
        items: [
          known,
          { ...known, coverageOnly: true, skillId: "s-chart" },
          lesson({ chapterId: "ch-pct", lessonId: "pct-2", skillId: "s-pct" }),
        ],
        skills: [
          { area: "Matemática", name: "Usar porcentagens", skillId: "s-pct", topics: [] },
          { area: chartArea, name: "Ler gráficos", skillId: "s-chart", topics: [] },
        ],
      });

    const together = read("Matemática");

    expect(together.lessons).toStrictEqual({ done: 1, known: 1, total: 2 });
    expect(together.subjects.map((subject) => subject.lessonsTotal)).toStrictEqual([2]);

    expect(
      together.subjects[0]?.chapters.map(({ lessonsDone, lessonsTotal }) => [
        lessonsDone,
        lessonsTotal,
      ]),
    ).toStrictEqual([[1, 2]]);

    const apart = read("Gráficos");

    expect(apart.lessons).toStrictEqual({ done: 1, known: 1, total: 2 });

    expect(
      apart.subjects.map((subject) => [subject.lessonsKnown, subject.lessonsTotal]),
    ).toStrictEqual([
      [1, 2],
      [0, 0],
    ]);

    expect(apart.subjects[1]?.notPlannedReason).toBeNull();
  });

  it("counts tested-out lessons apart from studied ones, so taking them back never lowers what was done", () => {
    expect(ethicsProgress("testedOut")).toStrictEqual([[1, 24, 25]]);
    expect(ethicsProgress("todo")).toStrictEqual([[1, 0, 25]]);
    expect(ethicsProgress("skipped")).toStrictEqual([[1, 0, 1]]);
  });

  it("marks a chapter done only by lessons the learner showed they know as known", () => {
    const skill = { area: "Ética", topics: [] };

    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      items: [
        lesson({ chapterId: "ch-code", lessonId: "code-1", skillId: "s-code", status: "done" }),
        lesson({
          chapterId: "ch-code",
          lessonId: "code-2",
          skillId: "s-code",
          status: "testedOut",
        }),
        lesson({
          chapterId: "ch-statute",
          lessonId: "statute-1",
          skillId: "s-statute",
          status: "testedOut",
        }),
        lesson({
          chapterId: "ch-statute",
          lessonId: "statute-2",
          skillId: "s-statute",
          status: "testedOut",
        }),
      ],
      skills: [
        { ...skill, name: "Aplicar o Código de Ética", skillId: "s-code" },
        { ...skill, name: "Aplicar o Estatuto", skillId: "s-statute" },
      ],
    });

    expect(
      syllabus.subjects[0]?.chapters.map((chapter) => [
        chapter.chapterId,
        chapter.state,
        chapter.known,
      ]),
    ).toStrictEqual([
      ["ch-code", "done", false],
      ["ch-statute", "done", true],
    ]);
  });

  it("shows the topics of a subject planned from an earlier reading without a status", () => {
    const nature = "Ciências da Natureza e suas Tecnologias";

    const syllabus = buildSyllabus({
      ...EMPTY_INPUT,
      items: [lesson({ chapterId: "ch-genetics", skillId: "s-genetics" })],
      notice: {
        ...EMPTY_NOTICE,
        subjects: [
          {
            group: null,
            matrix: ["H13 – Reconhecer mecanismos de transmissão da vida"],
            name: nature,
            questions: 45,
            share: null,
            shortName: "Natureza",
            topics: ["Moléculas, células e tecidos", "Hereditariedade e diversidade da vida"],
            writtenSections: [],
            writtenTasks: [],
          },
        ],
      },
      skills: [
        {
          area: nature,
          name: "Prever a transmissão de características",
          skillId: "s-genetics",
          topics: ["H13 – Reconhecer mecanismos de transmissão da vida"],
        },
      ],
    });

    const [subject] = syllabus.subjects;

    expect(subject?.topics.map((topic) => topic.status)).toStrictEqual([null, null]);
    expect(subject?.topicsStudied).toBeNull();
    expect(subject?.matrix).toStrictEqual(["H13 – Reconhecer mecanismos de transmissão da vida"]);
  });

  it("shows the option a learner picked inside the subject the notice counts it in, never as a subject of its own", () => {
    const languages = "Linguagens, Códigos e suas Tecnologias";
    const english = "Língua Inglesa";
    const math = "Matemática e suas Tecnologias";

    const input: SyllabusInput = {
      ...EMPTY_INPUT,
      items: [
        lesson({ chapterId: "ch-texts", skillId: "s-texts" }),
        lesson({ chapterId: "ch-english", skillId: "s-english" }),
        lesson({ chapterId: "ch-math", skillId: "s-math" }),
      ],
      notice: {
        ...EMPTY_NOTICE,
        subjects: [
          {
            group: null,
            name: languages,
            partOf: null,
            questions: 40,
            share: 0.4,
            shortName: null,
            topics: ["Estudo do texto argumentativo"],
            writtenSections: [],
            writtenTasks: [],
          },
          {
            group: null,
            name: english,
            partOf: languages,
            questions: 5,
            share: 0.05,
            shortName: "Inglês",
            topics: ["Vocábulos e expressões de textos em inglês e seu tema"],
            writtenSections: [],
            writtenTasks: [],
          },
          {
            group: null,
            name: math,
            partOf: null,
            questions: 45,
            share: 0.45,
            shortName: null,
            topics: ["Razões e proporções"],
            writtenSections: [],
            writtenTasks: [],
          },
        ],
      },
      skills: [
        {
          area: "Linguagens",
          name: "Interpretar textos argumentativos",
          skillId: "s-texts",
          topics: ["Estudo do texto argumentativo"],
        },
        {
          area: english,
          name: "Ler textos em inglês",
          skillId: "s-english",
          topics: ["Vocábulos e expressões de textos em inglês e seu tema"],
        },
        { area: "Matemática", name: "Usar proporções", skillId: "s-math", topics: [] },
      ],
    };

    const { subjects } = buildSyllabus(input);

    expect(subjects.map(({ name, questions }) => [name, questions])).toStrictEqual([
      [languages, 45],
      [math, 45],
    ]);

    expect(subjects[0]).toMatchObject({ areas: ["Linguagens", english], lessonsTotal: 2 });

    expect(subjects[0]?.topics.map(({ heading, name }) => [heading, name])).toStrictEqual([
      [null, "Estudo do texto argumentativo"],
      [english, "Vocábulos e expressões de textos em inglês e seu tema"],
    ]);

    expect(getSkillSubjects(input).get("s-english")).toBe("Linguagens");
  });
});

function noticeSubjectOf(name: string, partOf: string | null, share: number) {
  return {
    group: null,
    name,
    partOf,
    questions: 5,
    share,
    shortName: null,
    topics: [],
    writtenSections: [],
    writtenTasks: [],
  };
}

describe("a chapter that teaches skills of two subjects", () => {
  const mechanics = "Mechanics";
  const heat = "Thermodynamics";

  function sharedChapter() {
    return buildSyllabus({
      ...EMPTY_INPUT,
      chapterTitles: new Map([["ch-measure", "Measurement and experimental evidence"]]),
      items: [
        lesson({ chapterId: "ch-measure", lessonId: "measure-1", skillId: "s-motion" }),
        lesson({ chapterId: "ch-measure", lessonId: "measure-2", skillId: "s-motion" }),
        lesson({ chapterId: "ch-measure", lessonId: "measure-3", skillId: "s-gas" }),
        lesson({ chapterId: "ch-gas", lessonId: "gas-1", skillId: "s-gas", status: "done" }),
      ],
      notice: {
        ...EMPTY_NOTICE,
        subjects: [
          { ...noticeSubjectOf(mechanics, null, 0.5), topics: ["Motion"] },
          { ...noticeSubjectOf(heat, null, 0.5), topics: ["Gas laws"] },
        ],
      },
      skills: [
        { area: mechanics, name: "Measure motion", skillId: "s-motion", topics: ["Motion"] },
        { area: heat, name: "Measure a gas", skillId: "s-gas", topics: ["Gas laws"] },
      ],
    });
  }

  it("lists it once, whole, under the subject most of its lessons teach", () => {
    const syllabus = sharedChapter();

    const listed = syllabus.subjects.map((subject) => [
      subject.name,
      subject.chapters.map((chapter) => [chapter.title, chapter.lessonsTotal, chapter.position]),
    ]);

    expect(listed).toStrictEqual([
      [mechanics, [["Measurement and experimental evidence", 3, 1]]],
      [heat, [["A lesson", 1, 1]]],
    ]);
  });

  it("keeps each subject's lesson counts and links its topics to the chapter where it's listed", () => {
    const syllabus = sharedChapter();

    expect(
      syllabus.subjects.map((subject) => [subject.name, subject.lessonsDone, subject.lessonsTotal]),
    ).toStrictEqual([
      [mechanics, 0, 2],
      [heat, 1, 2],
    ]);

    expect(syllabus.lessons).toStrictEqual({ done: 1, known: 0, total: 4 });

    const gasLaws = syllabus.subjects[1]?.topics.find((topic) => topic.name === "Gas laws");

    expect(gasLaws?.chapters.map((chapter) => [chapter.title, chapter.position])).toStrictEqual([
      ["A lesson", 1],
      ["Measurement and experimental evidence", 1],
    ]);
  });
});

describe(matchWrittenParts, () => {
  const essayPart = "Prova de Conhecimentos Específicos e Redação";
  const practice = { subjects: [{ points: { name: essayPart } }] };

  it("gives a written part only to the subject whose own test it is, not to another subject of that part", () => {
    expect(
      matchWrittenParts({
        drafts: [
          { areas: ["Linguagens"], writtenSections: [] },
          { areas: ["Redação"], writtenSections: [essayPart] },
        ],
        practice,
        writtenAreas: new Set(["Redação"]),
      }),
    ).toStrictEqual([null, essayPart]);
  });

  it("gives the plan's own area for a written test the part no subject of the notice has", () => {
    expect(
      matchWrittenParts({
        drafts: [
          { areas: ["Mechanics"], writtenSections: [] },
          { areas: ["Extended-response problems"] },
        ],
        practice: { subjects: [{ points: { name: "Exam paper" } }] },
        writtenAreas: new Set(["Extended-response problems"]),
      }),
    ).toStrictEqual([null, "Exam paper"]);
  });
});
