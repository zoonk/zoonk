import { randomUUID } from "node:crypto";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { type FoundExam, listExamLookups } from "./exam-facts";
import { reviseUnderstanding } from "./revise-understanding";
import { toUnderstandingView } from "./understanding-view";

const TODAY = "2026-10-30";

const NOTICE_DAY = {
  date: "2099-11-08",
  estimated: false,
  label: "Day 1",
  registrationClosed: false,
  sitting: 0,
  source: { title: "Official notice", url: "https://example.com/notice.pdf" },
};

async function cardOf({
  found = () => null,
  goal,
}: {
  found?: (lookup: FoundExam["lookup"]) => FoundExam | null;
  goal: UnderstoodGoal;
}) {
  const understanding: GoalUnderstanding = { goals: [goal], route: "goals" };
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

async function instrumentView(instrument: string, language = "en") {
  const view = await toUnderstandingView({
    context: { goal: instrument, language, onboardingId: randomUUID(), today: TODAY },
    exams: [],
    understanding: { instrument, route: "instrument" },
  });

  return view.status === "goals" ? { card: view.goals[0], view } : { card: null, view };
}

describe(toUnderstandingView, () => {
  it("puts the script a learner named for Serbian in its own field, with the scripts to switch to", async () => {
    const card = await cardOf({
      goal: {
        countryDependent: false,
        kind: "language",
        subject: "Serbian",
        subjectIsDiscipline: false,
        targetLanguage: "sr-Latn",
        title: "Learn Serbian",
      },
    });

    expect(card?.draft).toMatchObject({ readingScript: "Latn", targetLanguage: "sr" });
    expect(card?.scriptChoices.map((choice) => choice.code)).toStrictEqual(["Cyrl", "Latn"]);
  });

  it("offers a company's open job to who wants it, never to who only mentions the company", async () => {
    const word = `halden${randomUUID().slice(0, 8)}`;
    const { organization } = await brandSiteFixture({ name: word });

    await db
      .update(tables.organizations)
      .set({ domain: `${word}.com` })
      .where(eq(tables.organizations.id, organization.id));

    await db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: `https://${word}.com/apply`,
        organizationId: organization.id,
        slug: "support",
        title: "Support Engineer",
      });

    const learn = (goal: Partial<UnderstoodGoal>) =>
      cardOf({
        goal: {
          countryDependent: false,
          institution: word,
          kind: "learn",
          subject: "Customer support",
          subjectIsDiscipline: false,
          title: "Get ready for the job",
          ...goal,
        },
      });

    await expect(learn({ targetPosition: "support engineer" })).resolves.toMatchObject({
      job: { opening: { slug: "support" } },
    });

    await expect(learn({ title: "Learn how they do support" })).resolves.toMatchObject({
      job: null,
    });

    await expect(learn({ role: "support engineer" })).resolves.toMatchObject({ job: null });
  });

  it("offers no scripts for a language written one way", async () => {
    const card = await cardOf({
      goal: {
        countryDependent: false,
        kind: "language",
        subject: "Spanish",
        subjectIsDiscipline: false,
        targetLanguage: "es",
        title: "Learn Spanish",
      },
    });

    expect(card?.draft).not.toHaveProperty("readingScript");
    expect(card?.scriptChoices).toStrictEqual([]);
  });

  it("keeps a language goal's focus on the card, balanced when the words gave none, and none for a certificate", async () => {
    const spanish = {
      countryDependent: false,
      kind: "language" as const,
      subject: "Spanish",
      subjectIsDiscipline: false,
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
        subjectIsDiscipline: false,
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
          examId: null,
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
          subjectIsDiscipline: false,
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
        examId: null,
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
        subjectIsDiscipline: false,
        title: "Pass it",
      },
    });

    expect(card?.examDates).toStrictEqual([NOTICE_DAY]);
    expect(card?.draft.details).not.toHaveProperty("examYear");
  });

  it("reads an instrument it teaches as a goal to play it, which the card can change", async () => {
    const { card, view } = await instrumentView("Sax");

    expect(card?.draft).toMatchObject({
      details: { playsInstrument: "altoSax" },
      instrument: "altoSax",
      kind: "learn",
      title: "Alto sax",
    });

    const understanding = view.status === "goals" ? view : { goals: [], status: "goals" as const };

    const changed = await reviseUnderstanding({
      edit: { field: "instrument", goal: 0, value: "tenorSax" },
      understanding,
    });

    expect(changed?.goals[0]?.draft).toMatchObject({
      displayName: "Tenor sax",
      instrument: "tenorSax",
      title: "Tenor sax",
    });
  });

  it("names an instrument it doesn't teach, with the ones it does", async () => {
    const { view } = await instrumentView("bagpipes");

    expect(view).toMatchObject({ instrument: "bagpipes", status: "instrument" });

    expect(view.status === "instrument" && view.instrumentChoices.map(({ id }) => id)).toContain(
      "guitar",
    );
  });
});
