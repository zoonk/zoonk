import { randomUUID } from "node:crypto";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { describe, expect, it } from "vitest";
import { type FoundExam, listExamLookups } from "./exam-facts";
import { toUnderstandingView } from "./understanding-view";

const TODAY = "2026-10-30";

const NOTICE_DAY = {
  date: "2099-11-08",
  estimated: false,
  label: "Day 1",
  registrationClosed: false,
  source: { title: "Official notice", url: "https://example.com/notice.pdf" },
};

async function cardOf({
  found = () => null,
  goal,
}: {
  found?: (lookup: FoundExam["lookup"]) => FoundExam | null;
  goal: UnderstoodGoal;
}) {
  const understanding: GoalUnderstanding = { followUps: [], goals: [goal], route: "goals" };
  const context = { goal: "a high score on the test", language: "en", onboardingId: randomUUID() };

  const exams = listExamLookups({
    language: "en",
    today: TODAY,
    understanding,
    words: context.goal,
  }).map((lookup) => (lookup ? found(lookup) : null));

  const view = await toUnderstandingView({
    context: { ...context, today: TODAY },
    exams,
    understanding,
  });

  return view.status === "goals" ? view.goals[0] : null;
}

describe(toUnderstandingView, () => {
  it("says on the draft that each candidate books the test", async () => {
    const card = await cardOf({
      goal: {
        countryDependent: false,
        examDay: "booked",
        examName: `Booked Test ${randomUUID()}`,
        examTarget: "score",
        kind: "exam",
        subject: "the test",
        title: "Prepare for the test",
      },
    });

    expect(card?.draft.details).toMatchObject({ examDay: "booked", examTarget: "score" });
  });

  it("keeps how much a learn goal asks for on the card, beside the draft a client sends back", async () => {
    const card = await cardOf({
      goal: {
        breadth: "bounded",
        countryDependent: false,
        kind: "learn",
        subject: "survivorship bias",
        title: "Understand survivorship bias",
      },
    });

    expect(card?.breadth).toBe("bounded");
    expect(card?.draft.details).not.toHaveProperty("breadth");
  });

  it("keeps a language goal's focus on the card, balanced when the words gave none, and none for a certificate", async () => {
    const spanish = {
      countryDependent: false,
      kind: "language" as const,
      subject: "Spanish",
      targetLanguage: "es",
      title: "Speak Spanish",
    };

    const [talk, plain, certificate] = await Promise.all([
      cardOf({ goal: { ...spanish, languageFocus: "conversation" } }),
      cardOf({ goal: spanish }),
      cardOf({ goal: { ...spanish, languageFocus: "conversation", reason: "Pass the DELE B2" } }),
    ]);

    expect([talk?.languageFocus, plain?.languageFocus, certificate?.languageFocus]).toStrictEqual([
      "conversation",
      "balanced",
      undefined,
    ]);

    expect(talk?.draft.details).not.toHaveProperty("languageFocus");
  });

  it("shows an exam's country as the learner said it, as whose exam it is", async () => {
    const card = await cardOf({
      goal: {
        contentCountry: "CA",
        countryDependent: true,
        examDay: "booked",
        examName: `Knowledge Test ${randomUUID()}`,
        kind: "exam",
        subject: "the driving test",
        title: "Pass the driving test",
      },
    });

    expect(card?.contentCountry).toMatchObject({
      code: "CA",
      editable: false,
      kind: "exam",
      source: "said",
    });
  });

  it("gives an exam the notice's days with their source, and remembers the day it offers next to a month the learner named", async () => {
    const blueprintId = randomUUID();

    const cardFor = (examMonth: number) =>
      cardOf({
        found: (lookup) => ({
          lookup,
          searched: [],
          stored: { blueprintId, dates: [NOTICE_DAY], pastYear: false },
        }),
        goal: {
          countryDependent: false,
          examMonth,
          examName: "Test Exam",
          examYear: 2099,
          kind: "exam",
          subject: "Test Exam",
          title: "Pass it",
        },
      });

    const [december, november] = await Promise.all([cardFor(12), cardFor(11)]);

    expect(december?.draft.examBlueprintId).toBe(blueprintId);
    expect(december?.examDates).toStrictEqual([NOTICE_DAY]);
    expect(december?.draft.details?.offeredNoticeDay).toBe("2099-11-08");
    expect(november?.draft.details?.offeredNoticeDay).toBeUndefined();
  });

  it("forgets a year whose exam is already over, so the next sitting is the exam's date everywhere", async () => {
    const card = await cardOf({
      found: (lookup) => ({
        lookup,
        searched: [],
        stored: { blueprintId: randomUUID(), dates: [NOTICE_DAY], pastYear: true },
      }),
      goal: {
        countryDependent: false,
        examDay: "official",
        examName: "Test Exam",
        examYear: 2025,
        kind: "exam",
        subject: "Test Exam",
        title: "Pass it",
      },
    });

    expect(card?.examDates).toStrictEqual([NOTICE_DAY]);
    expect(card?.draft.details).not.toHaveProperty("examYear");
  });

  it("keeps the position the reading recorded beside it, so an exam choice can tell it from a typed one", async () => {
    const card = await cardOf({
      goal: {
        countryDependent: false,
        examDay: "official",
        examName: `Civil Service Exam ${randomUUID()}`,
        examTarget: "position",
        kind: "exam",
        subject: "the exam",
        targetPosition: "Court analyst, information technology",
        title: "Pass the civil service exam",
      },
    });

    expect(card?.draft.details).toMatchObject({
      positionFromReading: "Court analyst, information technology",
      targetPosition: "Court analyst, information technology",
    });
  });
});
