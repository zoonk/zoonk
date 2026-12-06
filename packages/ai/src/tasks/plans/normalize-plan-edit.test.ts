import { describe, expect, it } from "vitest";
import { normalizePlanEdit } from "./normalize-plan-edit";

const input = {
  areas: ["Mathematics", "Natural sciences", "Língua Portuguesa"],
  dailyMinutesLimits: { max: 1440, min: 5 },
  goalKind: "exam",
  today: "2026-09-28",
};

function change(attrs: Partial<Parameters<typeof normalizePlanEdit>[0]["raw"]["changes"][number]>) {
  return {
    activities: null,
    areas: null,
    bias: null,
    cadence: null,
    date: null,
    kind: "setDailyMinutes",
    minutes: null,
    parts: null,
    start: null,
    topics: null,
    weekdays: null,
    ...attrs,
  };
}

describe(normalizePlanEdit, () => {
  it.each([
    { expected: "Operações com pilhas", scope: "step" as const },
    { expected: null, scope: "lesson" as const },
  ])(
    "deepens the step the learner is on only when they ask for it ($scope)",
    ({ expected, scope }) => {
      const result = normalizePlanEdit({
        input: {
          ...input,
          lesson: {
            area: "Mathematics",
            finished: true,
            skill: "Estruturas de dados",
            stepTopic: "Operações com pilhas",
            title: "Pilhas e filas",
          },
          request: "Mais aulas sobre isso",
        },
        raw: {
          changes: [change({ kind: "deepenTopic", scope })],
          summary: "Mais aulas sobre pilhas",
          understood: true,
        },
      });

      expect(result.operations).toStrictEqual([
        { kind: "deepenTopic", objective: expected, revise: false },
      ]);
    },
  );

  it("keeps the existing topic when changing which areas fund it", () => {
    const result = normalizePlanEdit({
      input: {
        ...input,
        openProposal: { area: "Mathematics", objective: "Ratios", status: "declined" },
        request: "Make room in natural sciences",
      },
      raw: {
        changes: [
          change({
            areas: ["  Natural sciences ", "Mathematics", "an area outside the plan"],
            kind: "reviseDeepening",
          }),
        ],
        summary: "Make room in natural sciences",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { kind: "deepenTopic", objective: null, payFrom: ["Natural sciences"], revise: true },
    ]);
  });

  it.each([
    { areas: [] },
    { areas: ["Mathematics", "unknown"] },
    { areas: ["Natural sciences", "Língua Portuguesa"] },
  ])("does not restrict donors to areas the learner did not name (%j)", ({ areas }) => {
    const result = normalizePlanEdit({
      input: {
        ...input,
        openProposal: { area: "Mathematics", objective: "Ratios", status: "declined" },
        request: "Take it from the other areas",
      },
      raw: {
        changes: [change({ areas, kind: "reviseDeepening" })],
        summary: "Take it from other areas",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { kind: "deepenTopic", objective: null, revise: true },
    ]);
  });

  it("lets the plan choose donors when a learner broadens a previously restricted trade", () => {
    const result = normalizePlanEdit({
      input: {
        ...input,
        openProposal: {
          area: "Mathematics",
          objective: "Ratios",
          payFrom: ["Natural sciences"],
          status: "declined",
        },
        request: "Take it from any other area.",
      },
      raw: {
        changes: [change({ areas: [], kind: "reviseDeepening" })],
        summary: "Take it from any other area",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { clearDonorRestriction: true, kind: "deepenTopic", objective: null, revise: true },
    ]);
  });

  it("uses the caller's time limits and preserves days off", () => {
    const result = normalizePlanEdit({
      input: { ...input, dailyMinutesLimits: { max: 90, min: 10 } },
      raw: {
        changes: [
          change({ kind: "setDailyMinutes", minutes: 2 }),
          change({ kind: "setWeekdayMinutes", minutes: 200, weekdays: [1] }),
          change({ kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] }),
        ],
        summary: "Change study time",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { kind: "setDailyMinutes", minutes: 10 },
      { kind: "setWeekdayMinutes", minutes: 90, weekdays: [1] },
      { kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] },
    ]);
  });

  it("narrows a focus to the part of an area the learner named, with that area's skills only", () => {
    const skills = [
      { area: "Natural sciences", name: "Explain heredity", skillId: "genetics" },
      { area: "Natural sciences", name: "Explain circuits", skillId: "circuits" },
      { area: "Natural sciences", name: "Name organic functions", skillId: "organic" },
      { area: "Mathematics", name: "Calculate percentages", skillId: "percentages" },
    ];

    const result = normalizePlanEdit({
      input: { ...input, skills },
      raw: {
        changes: [
          change({
            areas: ["Natural sciences"],
            kind: "focusAreas",
            parts: [
              {
                area: "natural sciences",
                name: " biology and chemistry ",
                skills: ["K1", "K3", "K4", "K9"],
              },
              { area: "History", name: "Brazil", skills: ["K2"] },
            ],
          }),
        ],
        summary: "Biology and chemistry get more time.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      {
        areas: ["Natural sciences"],
        kind: "focusAreas",
        parts: [
          {
            area: "Natural sciences",
            name: "Biology and chemistry",
            skillIds: ["genetics", "organic"],
          },
        ],
      },
    ]);
  });

  it("joins the parts the model split within one area, since a plan keeps one part per area", () => {
    const skills = [
      { area: "Natural sciences", name: "Explain heredity", skillId: "genetics" },
      { area: "Natural sciences", name: "Explain circuits", skillId: "circuits" },
      { area: "Natural sciences", name: "Name organic functions", skillId: "organic" },
    ];

    const result = normalizePlanEdit({
      input: { ...input, language: "pt", skills },
      raw: {
        changes: [
          change({
            areas: ["Natural sciences"],
            kind: "focusAreas",
            parts: [
              { area: "Natural sciences", name: "Biologia", skills: ["K1"] },
              { area: "Natural sciences", name: "Química", skills: ["K3", "K1"] },
            ],
          }),
        ],
        summary: "Mais biologia e química.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      {
        areas: ["Natural sciences"],
        kind: "focusAreas",
        parts: [
          {
            area: "Natural sciences",
            name: "Biologia e Química",
            skillIds: ["genetics", "organic"],
          },
        ],
      },
    ]);
  });

  it("never focuses an area the learner wants less of: it gets less time instead", () => {
    // "more Civil Procedure and less Philosophy": a model that also put Philosophy in the focus would
    // give it more time, the opposite of what the learner asked.
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ areas: ["Mathematics", "Natural sciences"], kind: "focusAreas" }),
          change({ areas: ["natural sciences", "History"], kind: "reduceAreas" }),
        ],
        summary: "More math, less science.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { areas: ["Mathematics"], kind: "focusAreas", parts: [] },
      { areas: ["Natural sciences"], kind: "reduceAreas" },
    ]);
  });

  it("drops a focus left with no area once the ones the learner wants less of are out", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ areas: ["Natural sciences"], kind: "focusAreas" }),
          change({ areas: ["Natural sciences"], kind: "reduceAreas" }),
        ],
        summary: "Less science.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([{ areas: ["Natural sciences"], kind: "reduceAreas" }]);
  });

  it("keeps a focus on part of an area over less time for the whole area", () => {
    // "more biology and chemistry, physics can be less": the part's focus already gives the rest of
    // the area less, and less time for the whole area would take biology and chemistry with it.
    const skills = [
      { area: "Natural sciences", name: "Explain heredity", skillId: "genetics" },
      { area: "Natural sciences", name: "Explain circuits", skillId: "circuits" },
    ];

    const result = normalizePlanEdit({
      input: { ...input, skills },
      raw: {
        changes: [
          change({
            areas: ["Natural sciences"],
            kind: "focusAreas",
            parts: [{ area: "Natural sciences", name: "biology", skills: ["K1"] }],
          }),
          change({ areas: ["Natural sciences"], kind: "reduceAreas" }),
        ],
        summary: "More biology, less physics.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      {
        areas: ["Natural sciences"],
        kind: "focusAreas",
        parts: [{ area: "Natural sciences", name: "Biology", skillIds: ["genetics"] }],
      },
    ]);
  });

  it.each([
    {
      expected: [{ area: "Ciências Humanas", name: "História", skillIds: ["republic"] }],
      request: "quero estudar mais história",
    },
    {
      expected: [{ area: "Ciências Humanas", name: "História", skillIds: ["republic"] }],
      request: "quero estudar mais história, é o que mais cai pra mim em humanas",
    },
    { expected: [], request: "quero mais ciências humanas, história também" },
  ])(
    "narrows a whole area to the subject the learner names ($request)",
    ({ expected, request }) => {
      const humanities = "Ciências Humanas";

      const skills = [
        {
          area: humanities,
          name: "Explicar a Primeira República",
          skillId: "republic",
          subject: "História",
        },
        { area: humanities, name: "Interpretar mapas", skillId: "maps", subject: "Geografia" },
      ];

      const result = normalizePlanEdit({
        input: { ...input, areas: ["Ciências da Natureza", humanities], request, skills },
        raw: {
          changes: [change({ areas: [humanities], kind: "focusAreas", parts: [] })],
          summary: "História vem primeiro.",
          understood: true,
        },
      });

      expect(result.operations).toStrictEqual([
        { areas: [humanities], kind: "focusAreas", parts: expected },
      ]);
    },
  );

  it("starts the areas the plan has past their basics, or from them again", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ areas: ["mathematics", "History"], kind: "setAreaStart", start: "pastBasics" }),
          change({ areas: ["Natural sciences"], kind: "setAreaStart", start: "basics" }),
          change({ areas: ["History"], kind: "setAreaStart", start: "pastBasics" }),
        ],
        summary: "Math starts past the basics.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { areas: ["Mathematics"], kind: "setAreaStart", start: "pastBasics" },
      { areas: ["Natural sciences"], kind: "setAreaStart", start: "basics" },
    ]);
  });

  it("leaves language practice out only in a language plan", () => {
    const raw = {
      changes: [
        change({ activities: ["writing", "writing"], kind: "skipActivities" }),
        change({ activities: ["listening"], kind: "restoreActivities" }),
      ],
      summary: "No more writing.",
      understood: true,
    };

    expect(
      normalizePlanEdit({ input: { ...input, goalKind: "language" }, raw }).operations,
    ).toStrictEqual([
      { activities: ["writing"], kind: "skipActivities" },
      { activities: ["listening"], kind: "restoreActivities" },
    ]);

    expect(normalizePlanEdit({ input, raw }).understood).toBe(false);
  });

  it("keeps valid changes and matches areas by case and accents", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ kind: "setWeekdayMinutes", minutes: 20.4, weekdays: [6, 0, 0, 9] }),
          change({ areas: ["mathematics", "lingua portuguesa", "History"], kind: "focusAreas" }),
          change({ bias: "morePractice", kind: "setPracticeBias" }),
        ],
        summary: " Weekends go down to 20 minutes. ",
        understood: true,
      },
    });

    expect(result).toStrictEqual({
      leftOut: [],
      operations: [
        { kind: "setWeekdayMinutes", minutes: 20, weekdays: [0, 6] },
        { areas: ["Mathematics", "Língua Portuguesa"], kind: "focusAreas", parts: [] },
        { bias: "morePractice", kind: "setPracticeBias" },
      ],
      summary: "Weekends go down to 20 minutes.",
      understood: true,
    });
  });

  it("drops changes the planner can't apply", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ date: "2026-09-01", kind: "setTargetDate" }),
          change({ date: "2026-02-30", kind: "addLightWeek" }),
          change({ areas: ["History"], kind: "skipAreas" }),
          change({ bias: "harder", kind: "setPracticeBias" }),
          change({ kind: "setWeekdayMinutes", minutes: 30, weekdays: [] }),
        ],
        summary: "Something changed.",
        understood: true,
      },
    });

    expect(result).toStrictEqual({ leftOut: [], operations: [], summary: "", understood: false });
  });

  it("keeps the parts of the request no change covers, so the buddy answers them too", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [change({ areas: ["Natural sciences"], kind: "focusAreas" })],
        leftOut: ["  mirar 800 pontos ", "", "mirar 800 pontos", "x".repeat(300)],
        summary: "Ciências da Natureza vem primeiro.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { areas: ["Natural sciences"], kind: "focusAreas", parts: [] },
    ]);

    expect(result.leftOut).toStrictEqual(["mirar 800 pontos", "x".repeat(300)]);
  });

  it("clamps minutes, turns a cleared date into no date and keeps a light week from today", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [
          change({ kind: "setDailyMinutes", minutes: 2000 }),
          change({ kind: "clearTargetDate" }),
          change({ date: "2026-09-28", kind: "addLightWeek" }),
        ],
        summary: "Done.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { kind: "setDailyMinutes", minutes: 1440 },
      { kind: "setTargetDate", targetDate: null },
      { kind: "addLightWeek", startDate: "2026-09-28" },
    ]);
  });

  it("spaces out written practice only for a plan with written tests, and its end only with a date", () => {
    const raw = {
      changes: [
        change({ cadence: "finalWeeks", kind: "setWrittenCadence" }),
        change({ cadence: "biweekly", kind: "setWrittenCadence" }),
      ],
      summary: "Redação só nas semanas finais.",
      understood: true,
    };

    const dated = normalizePlanEdit({
      input: { ...input, targetDate: "2026-11-08", writtenParts: ["Redação"] },
      raw,
    });

    const undated = normalizePlanEdit({
      input: { ...input, targetDate: null, writtenParts: ["Redação"] },
      raw,
    });

    const withoutWriting = normalizePlanEdit({
      input: { ...input, targetDate: "2026-11-08", writtenParts: [] },
      raw,
    });

    expect(dated.operations).toStrictEqual([
      { cadence: "finalWeeks", kind: "setWrittenCadence" },
      { cadence: "biweekly", kind: "setWrittenCadence" },
    ]);

    expect(undated.operations).toStrictEqual([{ cadence: "biweekly", kind: "setWrittenCadence" }]);
    expect(withoutWriting).toMatchObject({ operations: [], understood: false });
  });

  it("writes the summary's HTML entities as the letters they stand for", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [change({ kind: "setDailyMinutes", minutes: 30 })],
        summary: "Matem&aacute;tica vem primeiro a partir de agora.",
        understood: true,
      },
    });

    expect(result.summary).toBe("Matemática vem primeiro a partir de agora.");
  });

  it("returns nothing when the model says the request isn't a plan change", () => {
    const result = normalizePlanEdit({
      input,
      raw: {
        changes: [change({ minutes: 30 })],
        leftOut: ["what is a fraction"],
        summary: "x",
        understood: false,
      },
    });

    expect(result).toStrictEqual({ leftOut: [], operations: [], summary: "", understood: false });
  });

  it("keeps a topic's name and description whole past their targets", () => {
    const description = "d".repeat(201);

    const name =
      "Understanding the difference between association and causation in scientific research";

    const result = normalizePlanEdit({
      input: { ...input, areas: ["Ciências"], goalKind: "language" },
      raw: {
        changes: [change({ kind: "addTopics", topics: [{ area: null, description, name }] })],
        summary: "Entra no plano.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      { kind: "addTopics", startDate: null, topics: [{ area: null, description, name }] },
    ]);
  });

  it("adds the topics the learner asked for, each under an area the plan has or none", () => {
    const result = normalizePlanEdit({
      input: { ...input, areas: ["Inglês"], goalKind: "language" },
      raw: {
        changes: [
          change({
            kind: "addTopics",
            topics: [
              {
                area: "inglês",
                description: " Explicar uma consulta SQL a um entrevistador. ",
                name: " Explicar consultas SQL em entrevistas ",
              },
              {
                area: "Dados",
                description: "Apresentar um painel.",
                name: "Apresentar dashboards",
              },
              { area: null, description: "Sem nome.", name: "  " },
            ],
          }),
        ],
        summary: "SQL e dashboards entram no plano.",
        understood: true,
      },
    });

    expect(result.operations).toStrictEqual([
      {
        kind: "addTopics",
        startDate: null,
        topics: [
          {
            area: "Inglês",
            description: "Explicar uma consulta SQL a um entrevistador.",
            name: "Explicar consultas SQL em entrevistas",
          },
          { area: null, description: "Apresentar um painel.", name: "Apresentar dashboards" },
        ],
      },
    ]);
  });

  it.each([
    { date: "2026-09-28", expected: "2026-09-28", when: "today, for logo" },
    { date: "2026-10-05", expected: "2026-10-05", when: "next week" },
    { date: "2026-09-27", expected: null, when: "a day already past" },
    { date: "2027-04-07", expected: null, when: "the goal's own date" },
    { date: "next week", expected: null, when: "words instead of a day" },
  ])("starts added topics on the day the learner said: $when", ({ date, expected }) => {
    const result = normalizePlanEdit({
      input: { ...input, areas: ["Portfólio"], goalKind: "learn", targetDate: "2027-04-07" },
      raw: {
        changes: [
          change({
            date,
            kind: "addTopics",
            topics: [
              {
                area: "Portfólio",
                description: "Um estudo de caso com a escola.",
                name: "Conduzir um estudo de caso de UX na escola",
              },
            ],
          }),
        ],
        summary: "O projeto da escola entra no plano.",
        understood: true,
      },
    });

    expect(result.operations).toMatchObject([{ kind: "addTopics", startDate: expected }]);
  });
});
