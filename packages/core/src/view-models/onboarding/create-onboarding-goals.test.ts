import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mergeIntoSharedCopy, uploadWithSharedCopyFixture } from "../../_test-utils/merged-upload";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { moveLanguageGoalToExam } from "../../exams/move-language-goal";
import { findDetails } from "../../goals/_test-utils/find-details";
import { openingCourseFixture } from "../../goals/_test-utils/opening-course";
import { createPathGoals } from "../../goals/create-goals";
import { type GoalDraft } from "../../goals/goal-contract";
import { loadExplainGoal } from "../../library/explanations/explain-goal";
import { loadGoalMaterial } from "../../library/sources/goal-material";
import {
  dismissGoalUploadRequest,
  recordGoalResearchOutcome,
} from "../../library/sources/goal-upload-request";
import { isInputRangeError } from "../../plans/target-date-range";
import { getSession } from "../../users/get-session";
import { getLearnerToday } from "./_utils/understanding-view";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getPathOnboarding } from "./get-onboarding";
import { reviseOnboardingDraft } from "./revise-onboarding-draft";

const dayAheadZone = "Pacific/Kiritimati";

function learnGoal(details: GoalDraft["details"]): GoalDraft {
  return {
    details: { purpose: "overview", ...details },
    kind: "learn",
    language: "en",
    prompt: "Learn chess",
    targetDate: getLearnerToday(dayAheadZone),
    title: "Learn chess",
  };
}

function canadianExamGoal(examBlueprintId: string): GoalDraft {
  return {
    contentCountry: "CA",
    details: {},
    examBlueprintId,
    kind: "exam",
    language: "en",
    prompt: "Pass my private pilot exam in Canada",
    title: "Private pilot exam",
  };
}

function cardGoal(onboardingId: string, title = "Learn chess"): GoalDraft {
  return { ...learnGoal({ onboardingId }), targetDate: undefined, title };
}

async function confirm(goals: GoalDraft[]) {
  const created = await createPathGoals({ goals, timeZone: "UTC" });
  return created.status === "created" ? created.goals.map((goal) => goal.id) : [];
}

async function uploadFixture(userId: string) {
  const source = await sourceFixture({
    extractedText: "The cell cycle runs through G1, S, G2 and M.",
    kind: "upload",
    title: "Cell cycle.pdf",
  });

  await learnerSourceFixture({ sourceId: source.id, userId });
  return source.id;
}

/** For each source, the goals that read it as the learner's material. */
function findLinkedGoalIds(sourceIds: string[]) {
  return db.query.goalSources
    .findMany({
      columns: { goalId: true, sourceId: true },
      orderBy: { goalId: "asc" },
      where: { origin: "upload", sourceId: { in: [...sourceIds] } },
    })
    .then((links) =>
      sourceIds.map((id) =>
        links.filter((link) => link.sourceId === id).map((link) => link.goalId),
      ),
    );
}

function readMaterialIds(goalId: string | undefined) {
  return loadGoalMaterial(goalId ?? "").then((sources) => sources.map((source) => source.id));
}

function countClaims(userId: string) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind: "goal", userId }));
}

describe(createPathGoals, () => {
  it("starts a card's goal whose date is no longer ahead without it, and setup asks the date", async () => {
    const user = await userFixture();
    const card = await onboardingDraftFixture({ userId: user.id });
    mockSession(user.id);

    const created = await createPathGoals({
      goals: [{ ...learnGoal({ examDay: "booked", onboardingId: card.id }), kind: "exam" }],
      timeZone: dayAheadZone,
    });

    expect(created).toMatchObject({ goals: [{ examDate: null }], status: "created" });

    const goalId = created.status === "created" ? (created.goals[0]?.id ?? "") : "";
    const setup = await getPathOnboarding({ goalId });

    expect(setup.status === "ready" && setup.onboarding.steps).toContain("targetDate");
  });

  it("counts a card's date from one moment, so a confirm that crosses midnight still starts", async () => {
    const user = await userFixture();
    const card = await onboardingDraftFixture({ userId: user.id });
    freezeClock(new Date("2026-11-04T23:59:59.999Z"));
    mockSession(user.id);
    const signedIn = vi.mocked(getSession).getMockImplementation();

    vi.mocked(getSession).mockImplementation(async () => {
      vi.setSystemTime(new Date("2026-11-05T00:00:00.001Z"));
      return (await signedIn?.()) ?? null;
    });

    const created = await createPathGoals({
      goals: [{ ...learnGoal({ onboardingId: card.id }), kind: "exam", targetDate: "2026-11-05" }],
      timeZone: "UTC",
    });

    expect(created).toMatchObject({ goals: [{ examDate: null }], status: "created" });
  });

  it("keeps the card's reading of how much a learn goal asks for through an edit, never one a client sends", async () => {
    const user = await userFixture();
    const title = "Learn chess";
    mockSession(user.id);

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [
          {
            breadth: "bounded",
            draft: { details: {}, kind: "learn", language: "en", prompt: title, title },
            examDates: [],
            subjectIsDiscipline: false,
          },
        ],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals",
      },
      userId: user.id,
    });

    await expect(
      reviseOnboardingDraft({
        draftId: card.id,
        edit: { field: "displayName", goal: 0, value: "Chess" },
      }),
    ).resolves.toMatchObject({ status: "revised" });

    const [fromCard] = await confirm([
      {
        ...cardGoal(card.id, title),
        details: { breadth: "field", onboardingId: card.id, subjectIsDiscipline: true },
      },
    ]);

    const [unread] = await confirm([
      {
        ...learnGoal({ breadth: "bounded", subjectIsDiscipline: true }),
        prompt: "Openings",
        targetDate: undefined,
        title: "Openings",
      },
    ]);

    await expect(findDetails(fromCard)).resolves.toMatchObject({ breadth: "bounded" });
    await expect(findDetails(unread)).resolves.not.toHaveProperty("breadth");

    if (!fromCard || !unread) {
      throw new Error("The test requires both confirmed goals.");
    }

    await expect(
      db.query.goals.findFirst({ where: { id: fromCard } }).then(foundRow),
    ).resolves.toMatchObject({ subjectIsDiscipline: false });

    await expect(
      db.query.goals.findFirst({ where: { id: unread } }).then(foundRow),
    ).resolves.toMatchObject({ subjectIsDiscipline: false });
  });

  it("keeps the card's countries for a shared exam name through an edit, never ones a client sends", async () => {
    const user = await userFixture();
    const title = "Prepare for the Matura";
    mockSession(user.id);

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [
          {
            contentCountry: null,
            countryDependent: true,
            draft: {
              details: { examName: "Matura" },
              kind: "exam",
              language: "en",
              prompt: "I want to pass the Matura",
              title,
            },
            examCountries: ["PL", "AT"],
            examDates: [],
          },
        ],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals",
      },
      userId: user.id,
    });

    await expect(
      reviseOnboardingDraft({
        draftId: card.id,
        edit: { field: "displayName", goal: 0, value: "Matura" },
      }),
    ).resolves.toMatchObject({ status: "revised" });

    const [goalId] = await confirm([
      {
        details: { examCountries: ["US"], examName: "Matura", onboardingId: card.id },
        kind: "exam",
        language: "en",
        prompt: "I want to pass the Matura",
        title,
      },
    ]);

    await expect(findDetails(goalId)).resolves.toMatchObject({
      countryDependent: true,
      examCountries: ["PL", "AT"],
    });
  });

  describe("confirming a card again", () => {
    it("returns the goal it made instead of making and charging another", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const first = await confirm([cardGoal(card.id)]);
      const again = await confirm([cardGoal(card.id)]);

      expect(first).toHaveLength(1);
      expect(again).toStrictEqual(first);
      await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(1);
      await expect(countClaims(user.id)).resolves.toBe(1);
    });

    it("leaves the goal the learner studies now as it is", async () => {
      const user = await userFixture();

      const [first, second] = await Promise.all([
        onboardingDraftFixture({ userId: user.id }),
        onboardingDraftFixture({ userId: user.id }),
      ]);

      mockSession(user.id);

      await confirm([cardGoal(first.id)]);
      const [studied] = await confirm([cardGoal(second.id)]);
      await confirm([cardGoal(first.id)]);

      await expect(
        db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ activeGoalId: studied });
    });

    it("returns the newest of two live goals at one place, after one is restored", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const [restored] = await confirm([cardGoal(card.id)]);

      await db
        .update(tables.goals)
        .set({ status: "archived" })
        .where(eq(tables.goals.id, foundRow(restored)));

      const [newest] = await confirm([cardGoal(card.id)]);

      await db
        .update(tables.goals)
        .set({ status: "paused" })
        .where(eq(tables.goals.id, foundRow(restored)));

      await db
        .update(tables.goals)
        .set({ title: "Newest goal" })
        .where(eq(tables.goals.id, foundRow(newest)));

      await expect(confirm([cardGoal(card.id)])).resolves.toStrictEqual([newest]);
    });

    it("makes one goal when two confirms arrive at once", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const [first, second] = await Promise.all([
        confirm([cardGoal(card.id)]),
        confirm([cardGoal(card.id)]),
      ]);

      expect(first).toHaveLength(1);
      expect(second).toStrictEqual(first);
      await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(1);
    });

    it("returns each of a card's goals in its place", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);
      const goals = [cardGoal(card.id, "Learn chess"), cardGoal(card.id, "Learn go")];

      const first = await confirm(goals);
      const again = await confirm(goals);

      expect(first).toHaveLength(2);
      expect(again).toStrictEqual(first);
      await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(2);
    });

    it("starts a goal waiting on the card as a new goal", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const [first] = await confirm([cardGoal(card.id, "Learn chess")]);

      const waiting = await confirm([
        {
          ...cardGoal(card.id, "Learn go"),
          details: { onboardingId: card.id, onboardingPlace: 1 },
        },
      ]);

      expect(waiting).toStrictEqual([expect.not.stringMatching(first ?? "")]);
      await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(2);
    });

    it("starts the card's goal again once the learner archived it", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const [archived] = await confirm([cardGoal(card.id)]);

      await db
        .update(tables.goals)
        .set({ status: "archived" })
        .where(eq(tables.goals.id, foundRow(archived)));

      const again = await confirm([cardGoal(card.id)]);

      expect(again).toStrictEqual([expect.not.stringMatching(archived ?? "")]);
    });

    it("returns the exam goal a card's language goal moved to", async () => {
      const user = await userFixture();
      const card = await onboardingDraftFixture({ userId: user.id });
      mockSession(user.id);

      const english: GoalDraft = {
        details: { onboardingId: card.id, reason: "vou fazer o IELTS em março" },
        kind: "language",
        language: "pt",
        prompt: "Aprender inglês",
        targetLanguage: "en",
        title: "Aprender inglês",
      };

      const [languageGoal] = await confirm([english]);
      const moved = await moveLanguageGoalToExam(languageGoal ?? "");
      const again = await confirm([english]);

      expect(again).toStrictEqual([moved.status === "moved" ? moved.goal.id : "not moved"]);
    });

    it("refuses a card the learner doesn't own, another learner's or one an answer replaced, before charging", async () => {
      const [owner, other] = await Promise.all([userFixture(), userFixture()]);

      const [card, replaced] = await Promise.all([
        onboardingDraftFixture({ userId: owner.id }),
        onboardingDraftFixture({ userId: owner.id }),
      ]);

      mockSession(owner.id);
      await confirm([cardGoal(card.id)]);
      await db.delete(tables.onboardingDrafts).where(eq(tables.onboardingDrafts.id, replaced.id));

      const send = (draftId: string) =>
        createPathGoals({ goals: [cardGoal(draftId)], timeZone: "UTC" });

      await expect(Promise.all([send(replaced.id), send(replaced.id)])).resolves.toStrictEqual([
        { status: "invalidReference" },
        { status: "invalidReference" },
      ]);

      mockSession(other.id);

      await expect(send(card.id)).resolves.toStrictEqual({ status: "invalidReference" });

      await expect(
        Promise.all(
          [owner.id, other.id].map((userId) =>
            db.$count(tables.goals, eq(tables.goals.userId, userId)),
          ),
        ),
      ).resolves.toStrictEqual([1, 0]);

      await expect(
        Promise.all([countClaims(owner.id), countClaims(other.id)]),
      ).resolves.toStrictEqual([1, 0]);
    });
  });

  describe("a card sent with material", () => {
    it("creates its main goal with the draft's material and choice, whatever the client sends", async () => {
      const user = await userFixture();
      const sourceIds = await Promise.all([uploadFixture(user.id), uploadFixture(user.id)]);

      const card = await onboardingDraftFixture({
        materialIntent: "understand",
        sourceIds,
        userId: user.id,
      });

      mockSession(user.id);

      const sent: GoalDraft = {
        ...cardGoal(card.id),
        details: { materialIntent: "exam", onboardingId: card.id },
      };

      const [goalId] = await confirm([sent]);
      const again = await confirm([sent]);

      expect(again).toStrictEqual([goalId]);

      await expect(findDetails(goalId)).resolves.toMatchObject({ materialIntent: "understand" });

      await expect(findLinkedGoalIds(sourceIds)).resolves.toStrictEqual([[goalId], [goalId]]);
    });

    it("links only the card's material, never more the client sends with it", async () => {
      const user = await userFixture();
      const [notes, extra] = await Promise.all([uploadFixture(user.id), uploadFixture(user.id)]);
      const card = await onboardingDraftFixture({ sourceIds: [notes], userId: user.id });
      mockSession(user.id);

      const sent = { goals: [cardGoal(card.id)], timeZone: "UTC" };
      const created = await createPathGoals({ ...sent, sourceIds: [extra] });
      const again = await createPathGoals({ ...sent, sourceIds: [extra] });

      const goalId = created.status === "created" ? created.goals[0]?.id : undefined;

      expect(again).toMatchObject({ goals: [{ id: goalId }] });

      await expect(findLinkedGoalIds([notes, extra])).resolves.toStrictEqual([[goalId], []]);
    });

    it("explains a question asked with a photo from that photo, as the goal box sends it", async () => {
      const user = await userFixture();
      const photo = await uploadFixture(user.id);
      const question = "What does question 3 ask?";

      const card = await onboardingDraftFixture({
        prompt: question,
        sourceIds: [photo],
        userId: user.id,
      });

      mockSession(user.id);

      const [goalId] = await confirm([
        {
          details: { onboardingId: card.id, question },
          kind: "explain",
          language: "en",
          prompt: question,
          title: "What question 3 asks",
        },
      ]);

      await expect(loadExplainGoal(goalId ?? "")).resolves.toMatchObject({
        question,
        sourceIds: [photo],
      });
    });

    it("leaves out a choice the learner didn't make on the card", async () => {
      const user = await userFixture();
      const notes = await uploadFixture(user.id);
      const card = await onboardingDraftFixture({ sourceIds: [notes], userId: user.id });
      mockSession(user.id);

      const [goalId] = await confirm([
        { ...cardGoal(card.id), details: { materialIntent: "exam", onboardingId: card.id } },
      ]);

      await expect(findDetails(goalId)).resolves.not.toHaveProperty("materialIntent");
      await expect(findLinkedGoalIds([notes])).resolves.toStrictEqual([[goalId]]);
    });

    it("gives each card's goal the material it was sent with, even when another goal reads it", async () => {
      const user = await userFixture();
      const notes = await uploadFixture(user.id);

      const [first, second] = await Promise.all([
        onboardingDraftFixture({ materialIntent: "exam", sourceIds: [notes], userId: user.id }),
        onboardingDraftFixture({ materialIntent: "exam", sourceIds: [notes], userId: user.id }),
      ]);

      mockSession(user.id);
      const [firstGoal] = await confirm([cardGoal(first.id)]);
      const [secondGoal] = await confirm([cardGoal(second.id)]);

      expect(secondGoal).toStrictEqual(expect.any(String));
      expect(secondGoal).not.toBe(firstGoal);
      await expect(findDetails(secondGoal)).resolves.toMatchObject({ materialIntent: "exam" });

      await expect(
        Promise.all([readMaterialIds(firstGoal), readMaterialIds(secondGoal)]),
      ).resolves.toStrictEqual([[notes], [notes]]);
    });

    it("creates its main goal with an upload merged into a shared copy before the learner confirmed", async () => {
      const user = await userFixture();
      const { shared, upload } = await uploadWithSharedCopyFixture(user.id);

      const card = await onboardingDraftFixture({
        materialIntent: "exam",
        sourceIds: [upload.id],
        userId: user.id,
      });

      await mergeIntoSharedCopy(upload);
      mockSession(user.id);

      const [goalId] = await confirm([cardGoal(card.id)]);

      await expect(readMaterialIds(goalId)).resolves.toStrictEqual([shared.id]);
    });
  });

  it("asks later for the material a learner named and started without, until they answer", async () => {
    const user = await userFixture();

    const card = await onboardingDraftFixture({
      understanding: { goals: [], offersMaterial: true, status: "goals" },
      userId: user.id,
    });

    mockSession(user.id);
    const [goalId = ""] = await confirm([cardGoal(card.id)]);
    await recordGoalResearchOutcome({ goalId, runId: "run", uploadReason: null });

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({ researchUploadReason: "classMaterial" });

    await dismissGoalUploadRequest({ goalId });

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({ researchUploadReason: null });
  });

  it("links the material a client sends with an explanation", async () => {
    const user = await userFixture();
    const notes = await uploadFixture(user.id);
    mockSession(user.id);

    const created = await createPathGoals({
      goals: [
        {
          details: { question: "How does mitosis work?" },
          kind: "explain",
          language: "en",
          prompt: "How does mitosis work?",
          title: "How does mitosis work?",
        },
      ],
      sourceIds: [notes],
      timeZone: "UTC",
    });

    const goalId = created.status === "created" ? created.goals[0]?.id : undefined;

    await expect(findLinkedGoalIds([notes])).resolves.toStrictEqual([[goalId]]);
  });

  it("explains the question the learner's answers asked, whatever words a client sends", async () => {
    const user = await userFixture();
    const prompt = "Explain something";

    const turn = {
      answer: "Why is the sky blue?",
      choices: [],
      question: "What should I explain?",
    };

    const card = await onboardingDraftFixture({
      clarifications: [turn],
      prompt,
      understanding: { question: "Why the sky is blue", status: "explain" },
      userId: user.id,
    });

    mockSession(user.id);

    const [goalId] = await confirm([
      {
        details: { onboardingId: card.id, question: prompt },
        kind: "explain",
        language: "en",
        prompt,
        title: "Why the sky is blue",
      },
    ]);

    await expect(loadExplainGoal(goalId ?? "")).resolves.toMatchObject({
      question: `${prompt}\n\n${turn.question}\n${turn.answer}`,
    });
  });

  it("keeps an exam goal from another country's exam, as research does", async () => {
    await signInLearner();

    const [american, international] = await Promise.all([
      examBlueprintFixture({ country: "US", name: "Private Pilot Certificate" }),
      examBlueprintFixture({ country: "ZZ", name: "IELTS Academic" }),
    ]);

    const ids = await confirm([canadianExamGoal(american.id), canadianExamGoal(international.id)]);

    const goals = await db.query.goals.findMany({
      columns: { contentCountry: true, examBlueprintId: true, id: true },
      where: { id: { in: [...ids] } },
    });

    expect(ids.map((id) => goals.find((goal) => goal.id === id))).toStrictEqual([
      { contentCountry: "CA", examBlueprintId: null, id: ids[0] },
      { contentCountry: "CA", examBlueprintId: international.id, id: ids[1] },
    ]);
  });

  it("saves the first lesson the goal can start now, which a level answer moves until it's opened", async () => {
    const user = await signInLearner();

    const { chapters, course } = await openingCourseFixture({
      chapters: [{}, { level: "advanced" }],
      title: `Glaciers ${randomUUID()}`,
    });

    const [beginner, advanced] = chapters.map(({ lessons }) => lessons[0]?.id);

    const card = await onboardingDraftFixture({
      understanding: {
        goals: [{ breadth: "field", draft: cardGoal(randomUUID(), course.title), examDates: [] }],
        status: "goals",
      },
      userId: user.id,
    });

    const goal = {
      ...cardGoal(card.id, course.title),
      details: { onboardingId: card.id, purpose: "deep" },
    };

    const create = () => createPathGoals({ goals: [goal], timeZone: "UTC" });

    const created = await create();
    const goalId = created.status === "created" ? (created.goals[0]?.id ?? "") : "";

    expect(created).toMatchObject({ firstLesson: { id: beginner, status: "ready" } });

    const answerLevel = async (level: "advanced" | "intermediate" | "none") => {
      await answerPathOnboardingQuestion({ goalId, input: { level, question: "level" } });
      const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
      return saved.openingLessonId;
    };

    await expect(answerLevel("intermediate")).resolves.toBeNull();
    await expect(answerLevel("advanced")).resolves.toBe(advanced);

    await db
      .update(tables.goals)
      .set({ openingStartedAt: new Date() })
      .where(eq(tables.goals.id, goalId));

    await expect(answerLevel("none")).resolves.toBe(advanced);
    await expect(create()).resolves.toMatchObject({ firstLesson: { id: advanced } });
  });

  it("refuses a date no card gave", async () => {
    await signInLearner();

    const refusal = await createPathGoals({
      goals: [{ ...learnGoal({}), kind: "exam" }],
      timeZone: dayAheadZone,
    }).catch((error: unknown) => (isInputRangeError(error) ? error.issues : error));

    expect(refusal).toMatchObject([{ params: { bound: "earliest" } }]);
  });
});
