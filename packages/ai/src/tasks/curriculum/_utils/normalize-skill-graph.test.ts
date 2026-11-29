import { describe, expect, it } from "vitest";
import { EmptySkillGraphError } from "./empty-skill-graph-error";
import { type RawSkillGraph, normalizeSkillGraph } from "./normalize-skill-graph";

type RawSkillGraphSkill = RawSkillGraph["skills"][number];

function rawSkill(overrides: Partial<RawSkillGraphSkill> & { key: string }): RawSkillGraphSkill {
  return {
    area: "",
    course: "math",
    description: `${overrides.key} description`,
    estimatedLessons: 10,
    examWeight: null,
    level: "beginner",
    name: `Use ${overrides.key}`,
    outcome: false,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}

function rawGraph(
  skills: RawSkillGraphSkill[],
  overrides: Partial<RawSkillGraph> = {},
): RawSkillGraph {
  return {
    courses: [
      { countrySpecific: true, key: "math", levels: ["beginner"], title: " Mathematics " },
      {
        countrySpecific: false,
        key: "physics",
        levels: ["beginner"],
        title: "Classical mechanics",
      },
    ],
    phases: [
      { milestone: "Solve equations", title: "The math physics uses" },
      { milestone: "Predict motion", title: "Classical physics" },
      { milestone: "Unused", title: "Empty phase" },
    ],
    skills,
    ...overrides,
  };
}

function choiceOption(name: string, topic: string) {
  return {
    choiceGroup: "Língua Estrangeira",
    group: null,
    name,
    questions: 5,
    topics: [topic],
    weight: null,
  };
}

describe(normalizeSkillGraph, () => {
  it("keeps strategy out of required hours, phases and prerequisites", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "math", prerequisites: ["time-limit"] }),
        rawSkill({
          area: "Exam strategy",
          estimatedLessons: 45,
          extra: true,
          key: "time-limit",
          outcome: true,
          phase: 2,
          prerequisites: ["math"],
        }),
      ]),
    );

    expect(graph.skills).toMatchObject([{ key: "math", prerequisites: [] }]);
    expect(graph.estimatedHours).toBe(1);
    expect(graph.phases).toHaveLength(1);

    expect(graph.extraSkills).toMatchObject([
      {
        area: "Exam strategy",
        key: "extra:time-limit",
        outcome: false,
        phase: 1,
        prerequisites: [],
        topics: [],
      },
    ]);
  });

  it("keeps the first subject course even if the model calls it supporting", () => {
    const source = rawGraph([
      rawSkill({ course: "physics", key: "phenomena" }),
      rawSkill({ key: "algebra" }),
      rawSkill({ course: "physics", key: "application", phase: 2, prerequisites: ["algebra"] }),
    ]);

    const graph = normalizeSkillGraph({
      ...source,
      courses: source.courses.map((course) => ({ ...course, supporting: true })),
    });

    expect(graph.skills.map((skill) => [skill.key, skill.phase])).toStrictEqual([
      ["phenomena", 1],
      ["algebra", 2],
      ["application", 2],
    ]);

    expect(graph.courses.every((course) => !("supporting" in course))).toBe(true);
  });

  it("removes a supporting-only phase without losing its skills", () => {
    const source = rawGraph([
      rawSkill({ course: "physics", key: "phenomena", phase: 2 }),
      rawSkill({ key: "algebra" }),
      rawSkill({ course: "physics", key: "application", phase: 3, prerequisites: ["algebra"] }),
    ]);

    const graph = normalizeSkillGraph({
      ...source,
      courses: source.courses.map((course) => ({ ...course, supporting: course.key === "math" })),
    });

    expect(graph.phases.map((phase) => phase.title)).toStrictEqual([
      "Classical physics",
      "Empty phase",
    ]);

    expect(graph.skills.map((skill) => [skill.key, skill.phase])).toStrictEqual([
      ["phenomena", 1],
      ["algebra", 2],
      ["application", 2],
    ]);
  });

  it("places a bounded goal's supporting skills before their first use and drops unused ones", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "unused-foundation", supporting: true }),
        rawSkill({ course: "physics", key: "answer" }),
        rawSkill({ course: "physics", key: "read-case", phase: 1, prerequisites: ["meaning"] }),
        rawSkill({ key: "meaning", phase: 2, supporting: true }),
        rawSkill({ key: "field-survey", supporting: true }),
        rawSkill({ course: "physics", key: "hard-case", outcome: true, phase: 2 }),
      ]),
    );

    expect(graph.skills.map((skill) => [skill.key, skill.phase])).toStrictEqual([
      ["answer", 1],
      ["meaning", 1],
      ["read-case", 1],
      ["hard-case", 2],
    ]);
  });

  it("defers supporting skills to the first subject capability that uses them", () => {
    const source = rawGraph([
      rawSkill({ course: "physics", key: "phenomena" }),
      rawSkill({ key: "algebra" }),
      rawSkill({ key: "optimization", prerequisites: ["algebra"] }),
      rawSkill({ key: "probability", prerequisites: ["algebra"] }),
      rawSkill({ key: "calculus", prerequisites: ["algebra"] }),
      rawSkill({ course: "physics", key: "amplitudes", prerequisites: ["probability"] }),
      rawSkill({
        course: "physics",
        key: "formal-models",
        phase: 2,
        prerequisites: ["optimization", "calculus", "amplitudes"],
      }),
    ]);

    const courses = source.courses.map((course) => ({
      ...course,
      supporting: course.key === "math",
    }));

    const graph = normalizeSkillGraph({ ...source, courses });

    expect(graph.skills.map((skill) => [skill.key, skill.phase])).toStrictEqual([
      ["phenomena", 1],
      ["algebra", 1],
      ["probability", 1],
      ["amplitudes", 1],
      ["optimization", 2],
      ["calculus", 2],
      ["formal-models", 2],
    ]);

    expect(graph.estimatedHours).toBe(7);

    expect(graph.skills.map((skill) => skill.key).toSorted()).toStrictEqual(
      source.skills.map((skill) => skill.key).toSorted(),
    );
  });

  it("merges duplicate skills by key or name and keeps edges pointing at the survivor", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "algebra", name: "Solve linear equations" }),
        rawSkill({
          key: "equations",
          name: "solve LINEAR equations ",
          prerequisites: ["fractions"],
        }),
        rawSkill({ key: "fractions" }),
        rawSkill({ course: "physics", key: "motion", prerequisites: ["equations"] }),
      ]),
    );

    expect(graph.skills.map((skill) => skill.key)).toStrictEqual([
      "fractions",
      "algebra",
      "motion",
    ]);

    expect(graph.skills.find((skill) => skill.key === "algebra")?.prerequisites).toStrictEqual([
      "fractions",
    ]);

    expect(graph.skills.find((skill) => skill.key === "motion")?.prerequisites).toStrictEqual([
      "algebra",
    ]);
  });

  it("merges a skill repeated with articles and takes em dashes out", () => {
    const graph = normalizeSkillGraph(
      rawGraph(
        [
          rawSkill({ key: "tipos", name: "Distinguir tipos e gêneros textuais" }),
          rawSkill({ key: "generos", name: "Distinguir os tipos e gêneros textuais" }),
          rawSkill({
            description: "Read a graph — then decide.",
            key: "graphs",
            name: "Read graphs — bars and lines",
            prerequisites: ["generos"],
          }),
        ],
        { phases: [{ milestone: "Read — and decide", title: "Reading — data" }] },
      ),
    );

    expect(graph.skills.map((skill) => [skill.name, skill.prerequisites])).toStrictEqual([
      ["Distinguir tipos e gêneros textuais", []],
      ["Read graphs, bars and lines", ["tipos"]],
    ]);

    expect(graph.skills[1]?.description).toBe("Read a graph, then decide.");

    expect(graph.phases[0]).toMatchObject({
      milestone: "Read, and decide",
      title: "Reading, data",
    });
  });

  it("drops prerequisites that point nowhere, at the skill itself or close a cycle", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "a", prerequisites: ["b", "missing", "a"] }),
        rawSkill({ key: "b", prerequisites: ["a"] }),
      ]),
    );

    expect(graph.skills.map((skill) => [skill.key, skill.prerequisites])).toStrictEqual([
      ["b", []],
      ["a", ["b"]],
    ]);
  });

  it("moves skills after their prerequisites' phases and removes empty phases", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "vectors", phase: 2 }),
        rawSkill({ course: "physics", key: "forces", phase: 1, prerequisites: ["vectors"] }),
        rawSkill({ key: "fractions", phase: 9 }),
      ]),
    );

    expect(graph.phases.map((phase) => phase.title)).toStrictEqual([
      "Classical physics",
      "Empty phase",
    ]);

    expect(graph.skills.map((skill) => [skill.key, skill.phase])).toStrictEqual([
      ["vectors", 1],
      ["forces", 1],
      ["fractions", 2],
    ]);
  });

  it("sizes phases in hours of study from their lessons", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ estimatedLessons: 25, key: "a", phase: 1 }),
        rawSkill({ estimatedLessons: 15.4, key: "b", phase: 1 }),
        rawSkill({ estimatedLessons: 0, key: "c", phase: 2 }),
      ]),
    );

    expect(graph.skills.map((skill) => skill.estimatedLessons)).toStrictEqual([25, 15, 1]);
    expect(graph.phases.map((phase) => phase.estimatedHours)).toStrictEqual([4, 0.1]);
    expect(graph.estimatedHours).toBe(4.1);
  });

  it("keeps exam weights between 1 and 5 and leaves them empty outside exams", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ examWeight: 9, key: "a" }),
        rawSkill({ examWeight: 0, key: "b" }),
        rawSkill({ key: "c" }),
      ]),
    );

    expect(graph.skills.map((skill) => skill.examWeight)).toStrictEqual([5, 1, null]);
  });

  it("keeps a career goal's outcome skills marked, also when a duplicate carried the mark", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "research", name: "Plan user interviews" }),
        rawSkill({ key: "case", name: "Write a case study" }),
        rawSkill({ key: "case-again", name: "write a case study", outcome: true }),
        rawSkill({ key: "interview", name: "Present a portfolio in an interview", outcome: true }),
      ]),
    );

    expect(graph.skills.map((skill) => [skill.key, skill.outcome])).toStrictEqual([
      ["research", false],
      ["case", true],
      ["interview", true],
    ]);
  });

  it("keeps frame courses for coverage repair and lists every level band their skills use", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ key: "a", level: "intermediate" }),
        rawSkill({ course: "unknown", key: "b" }),
      ]),
    );

    expect(graph.courses).toStrictEqual([
      {
        countrySpecific: true,
        key: "math",
        levels: ["beginner", "intermediate"],
        title: "Mathematics",
      },
      {
        countrySpecific: false,
        key: "physics",
        levels: ["beginner"],
        title: "Classical mechanics",
      },
    ]);

    expect(graph.skills.map((skill) => skill.course)).toStrictEqual(["math", "math"]);
  });

  it("names a learn skill's area as the model wrote it, or by its course when it wrote none", () => {
    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ area: " Álgebra ", key: "a" }),
        rawSkill({ key: "b", topics: ["S1.1"] }),
      ]),
    );

    expect(graph.skills.map((skill) => [skill.area, skill.topics])).toStrictEqual([
      ["Álgebra", []],
      ["Mathematics", []],
    ]);
  });

  it("puts an exam's skills in the notice's subjects and topics, word for word", () => {
    const outline = {
      name: "Concurso",
      notes: [],
      subjects: [
        {
          group: "Conhecimentos básicos (P1)",
          name: "Língua Portuguesa",
          questions: null,
          topics: ["Domínio da ortografia", "Emprego do sinal indicativo de crase"],
          weight: null,
        },
        {
          group: "Conhecimentos básicos (P1)",
          name: "Noções de Direito Constitucional e de Regimento Interno da Câmara dos Deputados",
          questions: null,
          topics: ["Princípios fundamentais", "Poder Legislativo"],
          weight: null,
        },
      ],
      topicFrequency: [],
    };

    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ area: "Português", key: "spelling", topics: ["S1.1", "S1.2", "S9.9"] }),
        rawSkill({ area: "Direito Constitucional", key: "principles", topics: [] }),
        rawSkill({ area: "Constitucional", key: "congress", topics: ["poder legislativo"] }),
        rawSkill({ area: "Estratégia de prova", key: "blanks", topics: ["S1.1"] }),
        rawSkill({ area: "Prova discursiva", key: "essay", topics: [] }),
      ]),
      outline,
    );

    const constitutional = outline.subjects[1]?.name;

    expect(graph.skills.map((skill) => [skill.key, skill.area, skill.topics])).toStrictEqual([
      [
        "spelling",
        "Língua Portuguesa",
        ["Domínio da ortografia", "Emprego do sinal indicativo de crase"],
      ],
      ["principles", constitutional, []],
      ["congress", constitutional, ["Poder Legislativo"]],
      ["blanks", "Língua Portuguesa", ["Domínio da ortografia"]],
      ["essay", "Prova discursiva", []],
    ]);
  });

  it("keeps the skills of the notice's written test whole, as outcomes of an exam goal", () => {
    const outline = {
      name: "Concurso",
      notes: [],
      subjects: [
        {
          group: "Conhecimentos básicos (P1)",
          name: "Língua Portuguesa",
          questions: null,
          topics: ["1 Ortografia"],
          weight: null,
        },
        {
          group: "Prova discursiva (P3)",
          name: "Prova Discursiva",
          questions: null,
          topics: ["Questões discursivas", "Peça técnica"],
          weight: null,
        },
      ],
      topicFrequency: [],
    };

    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ area: "Língua Portuguesa", key: "spelling", topics: ["S1.1"] }),
        rawSkill({ area: "Prova Discursiva", key: "piece", topics: ["S2.2"] }),
      ]),
      outline,
    );

    expect(graph.skills.map((skill) => [skill.key, skill.outcome])).toStrictEqual([
      ["spelling", false],
      ["piece", true],
    ]);
  });

  it("never makes a skill wait for an option of a choice the learner may not take", () => {
    const outline = {
      name: "ENEM",
      notes: [],
      subjects: [
        {
          group: null,
          name: "Linguagens",
          questions: 40,
          topics: ["Estudo do texto"],
          weight: null,
        },
        choiceOption("Língua Inglesa", "Leitura em inglês"),
        choiceOption("Língua Espanhola", "Leitura em espanhol"),
      ],
      topicFrequency: [],
    };

    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ area: "Língua Inglesa", key: "english", topics: ["S2.1"] }),
        rawSkill({ area: "Língua Inglesa", key: "idioms", prerequisites: ["english"] }),
        rawSkill({ area: "Língua Espanhola", key: "spanish", prerequisites: ["english"] }),
        rawSkill({ area: "Linguagens", key: "reading", prerequisites: ["english", "spanish"] }),
      ]),
      outline,
    );

    expect(graph.skills.map((skill) => [skill.key, skill.prerequisites])).toStrictEqual([
      ["english", []],
      ["idioms", ["english"]],
      ["spanish", []],
      ["reading", []],
    ]);
  });

  it("binds topicless writing to its task's exact option and keeps common writing independent", () => {
    const french = "French";
    const spanish = "Spanish";

    const outline = {
      name: "Language exam",
      notes: [],
      subjects: [choiceOption(french, "French reading"), choiceOption(spanish, "Spanish reading")],
      topicFrequency: [],
      writtenTasks: [
        { description: "Write an argument", section: "Writing", subjects: [french, spanish] },
        { description: "Write a letter", section: "Writing", subjects: [french] },
      ],
    };

    const graph = normalizeSkillGraph(
      rawGraph([
        rawSkill({ area: french, key: "reading", topics: ["S1.1"] }),
        rawSkill({
          area: "Write an argument",
          key: "spanish",
          name: "Write a response",
          subject: spanish,
        }),
        rawSkill({
          area: "Write a letter",
          key: "french",
          name: "Write a response",
          prerequisites: ["reading"],
          subject: french,
        }),
        rawSkill({ area: "Write a letter", key: "invalid", subject: spanish }),
        rawSkill({ area: "Writing", key: "common", prerequisites: ["spanish", "french"] }),
      ]),
      outline,
    );

    expect(
      graph.skills.map(({ area, key, name, prerequisites, subject }) => [
        key,
        area,
        name,
        subject,
        prerequisites,
      ]),
    ).toStrictEqual([
      ["reading", french, "Use reading", undefined, []],
      ["spanish", "Writing", "Write a response (Spanish)", spanish, []],
      ["french", "Writing", "Write a response (French)", french, ["reading"]],
      ["common", "Writing", "Use common", undefined, []],
    ]);
  });

  it("rejects a graph without courses, phases or skills", () => {
    expect(() => normalizeSkillGraph(rawGraph([rawSkill({ key: "a" })], { phases: [] }))).toThrow();

    expect(() => normalizeSkillGraph(rawGraph([]))).toThrow(EmptySkillGraphError);
  });
});
