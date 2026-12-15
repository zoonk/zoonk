import { describe, expect, it } from "vitest";
import { type ExamAreaColor } from "../../exams/exam-area-colors";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { type FocusRow } from "./focus-test-contract";
import { type FocusPlan, toFocus } from "./focus-test-view";

const colorFor: ExamAreaColor = () => "tech";

const SUBJECTS = [
  { areas: ["Direito"], colorKey: "history", key: "Direito", name: "Direito", shortName: null },
  {
    areas: ["Português"],
    colorKey: "languages",
    key: "Português",
    name: "Português",
    shortName: null,
  },
  {
    areas: ["Ética geral", "Ética no serviço público"],
    colorKey: "business",
    key: "Ética na Administração Pública",
    name: "Ética na Administração Pública",
    shortName: "Ética",
  },
] satisfies (FocusRow["subject"] & { areas: string[] })[];

const ROWS: FocusRow[] = SUBJECTS.slice(0, 2).map(({ areas, ...subject }) => ({ areas, subject }));

const PROPOSAL: PlanChangeView = {
  canApply: true,
  canUndo: false,
  createdAt: "2026-11-11T12:00:00.000Z",
  effect: null,
  examDocument: "notice",
  id: "019c9bd7-bf11-73cb-9cc8-fe371298190d",
  kind: "edited",
  lessonsKnown: 0,
  officialDate: null,
  operations: [{ areas: ["Direito", "Português"], kind: "focusAreas" }],
  quote: "quote",
  reason: null,
  source: "focusTest",
  status: "proposed",
};

const SHORT: FocusPlan = { declined: false, focusAreas: [], handPicked: false, proposal: null };

describe(toFocus, () => {
  it.each([
    ["proposed", { ...SHORT, declined: true, proposal: PROPOSAL }],
    ["current", { ...SHORT, focusAreas: ["Português", "Direito"], handPicked: true }],
    ["handPicked", { ...SHORT, declined: true, focusAreas: ["Ética"], handPicked: true }],
    ["declined", { ...SHORT, declined: true, focusAreas: ["Ética"] }],
    ["suggested", { ...SHORT, focusAreas: ["Ética"] }],
    ["suggested", SHORT],
  ] as const)("reads %s from the plan's focus and the test's proposals", (state, plan) => {
    const focus = toFocus({ colorFor, plan, rows: ROWS, subjects: SUBJECTS });

    expect(focus?.state ?? null).toBe(state);
    expect(focus?.proposal ?? null).toBe(state === "proposed" ? PROPOSAL : null);
  });

  it("names the chosen subject once even when the recommendation is different", () => {
    const plan = {
      ...SHORT,
      focusAreas: ["Ética geral", "Ética no serviço público"],
      handPicked: true,
    };

    const focus = toFocus({ colorFor, plan, rows: ROWS, subjects: SUBJECTS });

    expect(focus?.currentSubjects).toStrictEqual(["Ética"]);
  });

  it("compares the new suggestion to the previous round independently of the chosen focus", () => {
    const plan = { ...SHORT, previousSuggestion: ["Português", "Direito"] };

    expect(toFocus({ colorFor, plan, rows: ROWS, subjects: SUBJECTS })?.suggestionChanged).toBe(
      false,
    );

    expect(
      toFocus({ colorFor, plan, rows: ROWS.slice(1), subjects: SUBJECTS })?.suggestionChanged,
    ).toBe(true);
  });

  it("shows no focus without rows", () => {
    expect(toFocus({ colorFor, plan: SHORT, rows: [], subjects: SUBJECTS })).toBeNull();
  });

  it("lists the subjects the waiting proposal names, whatever the test would suggest now", () => {
    const proposal: PlanChangeView = {
      ...PROPOSAL,
      operations: [
        {
          areas: ["Ética no serviço público", "Informática", "Ética geral", "Direito"],
          kind: "focusAreas",
        },
      ],
    };

    const focus = toFocus({
      colorFor,
      plan: { ...SHORT, proposal },
      rows: ROWS,
      subjects: SUBJECTS,
    });

    expect(focus).toStrictEqual({
      proposal,
      rows: [
        {
          areas: ["Ética geral", "Ética no serviço público"],
          subject: {
            colorKey: "business",
            key: "Ética na Administração Pública",
            name: "Ética na Administração Pública",
            shortName: "Ética",
          },
        },
        {
          areas: ["Informática"],
          subject: { colorKey: "tech", key: "Informática", name: "Informática", shortName: null },
        },
        {
          areas: ["Direito"],
          subject: { colorKey: "history", key: "Direito", name: "Direito", shortName: null },
        },
      ],
      state: "proposed",
    });
  });

  it("lists a waiting proposal's subjects when the test suggests nothing now", () => {
    const focus = toFocus({
      colorFor,
      plan: { ...SHORT, proposal: PROPOSAL },
      rows: [],
      subjects: SUBJECTS,
    });

    expect(focus?.rows.map((row) => row.subject.name)).toStrictEqual(["Direito", "Português"]);
  });
});
