import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { buildExamIdentityKey } from "../../library/exams/exam-identity";
import { getTargetDateBounds } from "../../plans/target-date-bounds";
import { isInputRangeError } from "../../plans/target-date-range";
import { getLearnerToday } from "./_utils/understanding-view";
import { type GoalUnderstandingView } from "./onboarding-contract";
import { reviseOnboardingDraft } from "./revise-onboarding-draft";

async function createExam() {
  const examName = `Test Exam ${randomUUID()}`;
  const source = await sourceFixture({ title: "Official notice" });
  const citation = { passage: "The exam takes place on", sourceId: source.id };

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: [
        { citation, date: "2099-11-08", kind: "exam", label: "Day 1", startTime: null },
        { citation, date: "2099-11-15", kind: "exam", label: "Day 2", startTime: null },
      ],
      year: 2099,
    },
    identityKey: buildExamIdentityKey({ country: "BR", name: examName, ownerId: null, role: null }),
    name: examName,
  });

  return { blueprint, examName, source };
}

function examCard({
  blueprintId,
  examName,
  targetDate,
}: {
  blueprintId: string;
  examName: string;
  targetDate: string;
}) {
  return {
    goals: [
      {
        draft: {
          details: { examName, examYear: 2099, studyTimeNote: "At night", targetScore: "700" },
          examBlueprintId: blueprintId,
          kind: "exam" as const,
          language: "en",
          prompt: "pass the exam by june 2099",
          targetDate,
          title: "Pass the exam in 2099",
        },
        examDates: [],
      },
      {
        draft: {
          details: { studyTimeNote: "At night", subject: "English" },
          kind: "learn" as const,
          language: "en",
          prompt: "pass the exam by june 2099",
          title: "Learn English",
        },
        examDates: [],
      },
    ],
    schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: "At night" },
    status: "goals" as const,
  };
}

async function setup({
  targetDate = "2099-06-01",
  timeZone = "UTC",
}: { targetDate?: string; timeZone?: string } = {}) {
  const [user, exam] = await Promise.all([userFixture(), createExam()]);
  mockSession(user.id);

  const draft = await onboardingDraftFixture({
    timeZone,
    understanding: examCard({
      blueprintId: exam.blueprint.id,
      examName: exam.examName,
      targetDate,
    }),
    userId: user.id,
  });

  return { draft, exam, user };
}

type Goals = Extract<GoalUnderstandingView, { status: "goals" }>;

function readCard(result: Awaited<ReturnType<typeof reviseOnboardingDraft>>): Goals {
  const understanding = result.status === "revised" ? result.draft.understanding : null;

  if (understanding?.status !== "goals") {
    throw new Error(`Expected a revised card, got ${result.status}`);
  }

  return understanding;
}

function languageGoal(targetLanguage: string) {
  return {
    draft: {
      kind: "language" as const,
      language: "en",
      prompt: `I want to learn ${targetLanguage}`,
      targetLanguage,
      title: "Learn it",
    },
    examDates: [],
  };
}

describe(reviseOnboardingDraft, () => {
  it("reads an older card and edits only its display name", async () => {
    const { draft } = await setup();

    const card = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "displayName", goal: 1, value: "English for travel" },
      }),
    );

    expect(card.goals[0]?.draft.displayName).toBeTruthy();

    expect(card.goals[1]?.draft).toMatchObject({
      displayName: "English for travel",
      title: "Learn English",
    });
  });

  it("renames one goal and leaves the rest of the card as it was", async () => {
    const { draft, exam } = await setup();

    const card = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "title", goal: 1, value: "Speak English at work" },
      }),
    );

    expect(card.goals.map((goal) => goal.draft.title)).toStrictEqual([
      "Pass the exam in 2099",
      "Speak English at work",
    ]);

    expect(card.goals[1]?.draft.details?.onboardingId).toBe(draft.id);
    expect(card.goals[0]?.draft.details?.examName).toBe(exam.examName);
  });

  it("keeps the learner's own deadline in place of the exam's dates, and null brings them back", async () => {
    const { draft } = await setup();

    const ownDate = `${new Date().getUTCFullYear() + 2}-09-30`;

    const own = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetDate", goal: 0, value: ownDate },
      }),
    );

    expect(own.goals[0]?.draft.targetDate).toBe(ownDate);

    const cleared = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetDate", goal: 0, value: null },
      }),
    );

    expect(cleared.goals[0]?.draft).not.toHaveProperty("targetDate");
  });

  it("changes or removes a detail the words gave", async () => {
    const { draft } = await setup();

    const changed = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetScore", goal: 0, value: "750" },
      }),
    );

    expect(changed.goals[0]?.draft.details?.targetScore).toBe("750");

    const removed = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetScore", goal: 0, value: null },
      }),
    );

    expect(removed.goals[0]?.draft.details).not.toHaveProperty("targetScore");
  });

  it("lets go of the exam found for one job when the learner corrects it to another", async () => {
    const { draft, exam } = await setup();

    const edit = async (field: "targetPosition" | "targetScore") =>
      readCard(
        await reviseOnboardingDraft({
          draftId: draft.id,
          edit: { field, goal: 0, value: "Técnico" },
        }),
      ).goals[0]?.draft;

    await expect(edit("targetScore")).resolves.toMatchObject({
      examBlueprintId: exam.blueprint.id,
    });

    await expect(edit("targetPosition")).resolves.not.toHaveProperty("examBlueprintId");
  });

  it("refuses a deadline past what a plan reaches before the card is saved", async () => {
    const { draft } = await setup();
    const value = `${new Date().getUTCFullYear() + 11}-01-01`;

    await expect(
      reviseOnboardingDraft({ draftId: draft.id, edit: { field: "targetDate", goal: 0, value } }),
    ).rejects.toSatisfy(isInputRangeError);

    const stored = foundRow(await db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }));

    expect(stored.updatedAt).toStrictEqual(draft.updatedAt);
  });

  it("takes a deadline from the day after the learner's today, as the goal it becomes does", async () => {
    const timeZone = "Pacific/Kiritimati";
    // The card was read before its own date went by, so even that date is refused now.
    const { draft } = await setup({ targetDate: "2001-01-01", timeZone });
    const today = getLearnerToday(timeZone);
    const tomorrow = getTargetDateBounds(today).min;

    const refusals = await Promise.all(
      ["2001-01-01", today].map((value) =>
        reviseOnboardingDraft({ draftId: draft.id, edit: { field: "targetDate", goal: 0, value } })
          .then(() => null)
          .catch((error: unknown) => (isInputRangeError(error) ? error.issues : error)),
      ),
    );

    const earliest = { params: { bound: "earliest", limit: tomorrow } };

    expect(refusals).toMatchObject([[earliest], [earliest]]);

    const stored = foundRow(await db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }));

    expect(stored.updatedAt).toStrictEqual(draft.updatedAt);

    const card = readCard(
      await reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetDate", goal: 0, value: tomorrow },
      }),
    );

    expect(card.goals[0]?.draft.targetDate).toBe(tomorrow);
  });

  it("sets or clears a language goal's country, only one its language lists", async () => {
    const user = await signInLearner();

    const draft = await onboardingDraftFixture({
      understanding: {
        goals: [
          {
            draft: {
              kind: "language" as const,
              language: "en",
              prompt: "I want to learn Spanish",
              targetLanguage: "es",
              title: "Learn Spanish",
            },
            examDates: [],
          },
        ],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals" as const,
      },
      userId: user.id,
    });

    const edit = (value: string | null) =>
      reviseOnboardingDraft({ draftId: draft.id, edit: { field: "targetRegion", goal: 0, value } });

    expect(readCard(await edit("AR")).goals[0]?.draft.targetRegion).toBe("AR");
    await expect(edit("PT")).resolves.toStrictEqual({ status: "invalid" });
    expect(readCard(await edit(null)).goals[0]?.draft).not.toHaveProperty("targetRegion");
  });

  it("changes the script a Serbian goal's learner named, only to one Serbian is read in", async () => {
    const user = await signInLearner();

    const draft = await onboardingDraftFixture({
      understanding: {
        goals: [languageGoal("sr-Latn"), languageGoal("es")],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals" as const,
      },
      userId: user.id,
    });

    const edit = (goal: number) =>
      reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "readingScript", goal, value: "Cyrl" },
      });

    expect(readCard(await edit(0)).goals[0]?.draft).toMatchObject({
      readingScript: "Cyrl",
      targetLanguage: "sr",
    });

    await expect(edit(1)).resolves.toStrictEqual({ status: "invalid" });
  });

  it("refuses fixes that don't apply to the goal", async () => {
    const { draft } = await setup();

    const result = await reviseOnboardingDraft({
      draftId: draft.id,
      edit: { field: "title", goal: 5, value: "More" },
    });

    expect(result.status).toBe("invalid");

    const stored = foundRow(await db.query.onboardingDrafts.findFirst({ where: { id: draft.id } }));

    expect(stored.updatedAt).toStrictEqual(draft.updatedAt);
  });

  it("can't fix a card still being read or already confirmed", async () => {
    const user = await signInLearner();

    const [reading, confirmed] = await Promise.all([
      onboardingDraftFixture({ status: "understanding", userId: user.id }),
      onboardingDraftFixture({ userId: user.id }),
    ]);

    await goalFixture({ details: { onboardingId: confirmed.id }, userId: user.id });
    const edit = { field: "title" as const, goal: 0, value: "Something else" };

    await expect(reviseOnboardingDraft({ draftId: reading.id, edit })).resolves.toStrictEqual({
      status: "conflict",
    });

    await expect(reviseOnboardingDraft({ draftId: confirmed.id, edit })).resolves.toStrictEqual({
      status: "conflict",
    });
  });

  it("only fixes the learner's own drafts", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const draft = await onboardingDraftFixture({ userId: owner.id });
    mockSession(other.id);

    await expect(
      reviseOnboardingDraft({
        draftId: draft.id,
        edit: { field: "title", goal: 0, value: "Mine" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
