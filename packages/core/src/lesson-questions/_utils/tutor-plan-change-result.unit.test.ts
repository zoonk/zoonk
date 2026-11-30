import { describe, expect, it } from "vitest";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { toPlanChangeModelResult } from "./tutor-plan-change-result";

const CHANGE: PlanChangeView = {
  behind: null,
  canApply: true,
  canUndo: false,
  createdAt: "2026-10-08T12:00:00.000Z",
  days: null,
  effect: {
    areaStarts: [{ after: "2026-10-07", area: "Língua Inglesa", before: "2026-10-08" }],
    endDateAfter: "2027-01-10",
    endDateBefore: "2027-01-10",
    lessonsAdded: 4,
    lessonsRemoved: 2,
    weeklyEvents: { after: 6, before: 0, kind: "mock" },
  },
  examDocument: "notice",
  id: "019c9bd7-bf11-73cb-9cc8-fe371298190d",
  kind: "edited",
  lessonsSkipped: 0,
  officialDate: null,
  operations: [
    { kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] },
    {
      areas: ["Ciências da Natureza", "Língua Inglesa"],
      kind: "focusAreas",
      parts: [{ area: "Ciências da Natureza", name: "Biologia", skillIds: ["skill"] }],
    },
  ],
  quote: "quote",
  reason: null,
  seen: false,
  source: "planEdit",
  status: "proposed",
  todaySession: null,
};

describe(toPlanChangeModelResult, () => {
  it("names the topic a deepening card goes into, so the buddy can say it", () => {
    const result = toPlanChangeModelResult({
      cautions: [],
      change: {
        ...CHANGE,
        deepen: {
          donors: [],
          incoming: [{ day: "2026-10-09", kind: "redo", title: "Pilhas e filas" }],
          keptArea: "Desenvolvimento de sistemas",
          topic: "Pilhas e filas",
        },
      },
      leftOut: [],
      replaced: [],
      status: "proposed",
    });

    expect(result).toStrictEqual({
      keptArea: "Desenvolvimento de sistemas",
      leftOut: [],
      status: "deepening",
      topic: "Pilhas e filas",
    });
  });

  it("tells the buddy what the change does as the card says it, never the asked-for intent", () => {
    expect(
      toPlanChangeModelResult({
        cautions: [],
        change: CHANGE,
        leftOut: [],
        replaced: [],
        status: "proposed",
      }),
    ).toStrictEqual({
      cautions: [],
      changes:
        "Sunday: rest day, nothing planned; more time and depth for Biologia, Língua Inglesa; weekly mocks move from Sunday to Saturday",
      effect: {
        areaStarts: [
          {
            area: "Língua Inglesa",
            firstLessonNow: "2026-10-08",
            firstLessonWithChange: "2026-10-07",
          },
        ],
        endDateAfter: null,
        endDateBefore: null,
        lessonCount: { count: 2, kind: "more" },
      },
      leftOut: [],
      officialExamDate: null,
      status: "proposed",
    });
  });

  it("says when the added topics start, and the plan's end only when the change moves it", () => {
    const result = toPlanChangeModelResult({
      cautions: [],
      change: {
        ...CHANGE,
        effect: {
          addedTopicsStart: "2026-10-10",
          endDateAfter: "2027-04-07",
          endDateBefore: "2027-04-07",
          lessonsAdded: 8,
          lessonsRemoved: 13,
        },
        operations: [
          {
            kind: "addSkills",
            skills: [
              {
                area: "Portfólio",
                beforeSkillId: null,
                lessons: 8,
                name: "Investigar o calendário da escola",
                skillId: "skill",
              },
            ],
          },
        ],
      },
      leftOut: [],
      replaced: [],
      status: "proposed",
    });

    expect(result).toMatchObject({
      changes: "adds Investigar o calendário da escola",
      effect: { addedTopicsStart: "2026-10-10", endDateAfter: null, endDateBefore: null },
    });
  });

  it("gives no lesson count when topics leave, so taking a subject out never reads as adding lessons", () => {
    const result = toPlanChangeModelResult({
      cautions: [],
      change: {
        ...CHANGE,
        effect: {
          endDateAfter: "2026-11-08",
          endDateBefore: "2026-11-08",
          lessonsAdded: 151,
          lessonsRemoved: 115,
          topicsLeftOut: [{ area: "Redação", topics: ["Texto dissertativo-argumentativo"] }],
        },
        operations: [{ areas: ["Redação"], kind: "skipAreas" }],
      },
      leftOut: [],
      replaced: [],
      status: "proposed",
    });

    expect(result).toMatchObject({
      changes: "Redação left out of the plan",
      effect: {
        topicsLeftOut: [{ area: "Redação", topics: ["Texto dissertativo-argumentativo"] }],
      },
    });

    expect(result).not.toHaveProperty("effect.lessonCount");
    expect(result).not.toHaveProperty("effect.lessonsAdded");
    expect(result).not.toHaveProperty("effect.lessonsRemoved");
  });

  it("gives one net lesson count, estimated when some lessons aren't written yet", () => {
    const result = toPlanChangeModelResult({
      cautions: [],
      change: {
        ...CHANGE,
        effect: {
          endDateAfter: null,
          endDateBefore: null,
          lessonsAdded: 22,
          lessonsAddedEstimated: true,
          lessonsRemoved: 45,
        },
      },
      leftOut: [],
      replaced: [],
      status: "proposed",
    });

    expect(result).toMatchObject({
      effect: { lessonCount: { count: 23, estimated: true, kind: "fewer" } },
    });
  });

  it("gives no lesson count when the change keeps as many lessons", () => {
    const result = toPlanChangeModelResult({
      cautions: [],
      change: {
        ...CHANGE,
        effect: { endDateAfter: null, endDateBefore: null, lessonsAdded: 25, lessonsRemoved: 25 },
      },
      leftOut: [],
      replaced: [],
      status: "proposed",
    });

    expect(result).not.toHaveProperty("effect.lessonCount");
  });
});
