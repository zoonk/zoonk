import { randomUUID } from "node:crypto";
import { findExamDate } from "@zoonk/ai/tasks/goals/find-exam-date";
import { understandGoal as runUnderstandGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { classifyUnsafePrompt } from "@zoonk/ai/tasks/identity/unsafe-prompt";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { GUEST_OUT_OF_HELP, useGuestOutOfHelp } from "../../_test-utils/guest-out-of-help";
import { mergeIntoSharedCopy, uploadWithSharedCopyFixture } from "../../_test-utils/merged-upload";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { analytics } from "../../_test-utils/test-boundaries";
import { createPathGoals } from "../../goals/create-goals";
import { findGoalClarifications } from "../../goals/find-goal-clarifications";
import { readingKey } from "./_utils/understanding-cache";
import { startGoalUnderstanding } from "./start-goal-understanding";

function uniqueGoal(text: string) {
  return `${text} ${randomUUID()}`;
}

function countAssists(userId: string) {
  return db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId }));
}

async function uploadFixture({
  text = "Mitosis splits one cell into two.",
  title,
  userId,
}: {
  text?: string | null;
  title: string;
  userId: string;
}) {
  const source = await sourceFixture({ extractedText: text, kind: "upload", title });
  await learnerSourceFixture({ sourceId: source.id, userId });
  return source;
}

const CACHED_READING = {
  goals: [
    {
      countryDependent: false,
      kind: "learn" as const,
      subject: "Biology",
      subjectIsDiscipline: true,
      title: "Learn biology",
    },
  ],
  route: "goals" as const,
};

function countDrafts(userId: string) {
  return db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.userId, userId));
}

describe(startGoalUnderstanding, () => {
  it("accepts only one answer to an owned question and carries the original material into the new draft", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const source = await uploadFixture({ title: "My notes", userId: user.id });
    const pending = { choices: ["Cells", "Genetics"], question: "Which topic?" };

    const draft = await onboardingDraftFixture({
      materialIntent: "understand",
      prompt: "My class",
      sourceIds: [source.id],
      understanding: { ...pending, status: "unclear" },
      userId: user.id,
    });

    const request = {
      answering: { answer: " Cells ", draftId: draft.id },
      goal: "Different words",
      language: "en",
    };

    mockGuestSession(other.id);

    await expect(startGoalUnderstanding(request)).resolves.toStrictEqual({ status: "conflict" });

    mockGuestSession(user.id);

    const results = await Promise.all([
      startGoalUnderstanding(request),
      startGoalUnderstanding(request),
    ]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "conflict",
      "understanding",
    ]);

    await expect(countAssists(user.id)).resolves.toBe(1);

    await expect(
      db.query.onboardingDrafts.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([
      {
        clarifications: [{ ...pending, answer: "Cells" }],
        materialIntent: "understand",
        prompt: draft.prompt,
        sourceIds: [source.id],
      },
    ]);
  });

  it("keeps what the learner answered when they add material to the same words", async () => {
    const user = await signInLearner();
    const source = await uploadFixture({ title: "My notes", userId: user.id });
    const answered = { answer: "Meiosis, from my notes", choices: [], question: "Which topic?" };

    const draft = await onboardingDraftFixture({
      clarifications: [answered],
      prompt: "Help me prepare",
      userId: user.id,
    });

    const send = (goal: string) =>
      startGoalUnderstanding({
        answersFrom: draft.id,
        goal,
        language: "en",
        sourceIds: [source.id],
      });

    await expect(send(draft.prompt)).resolves.toMatchObject({
      draft: { clarifications: [answered], sources: [{ id: source.id }] },
    });

    await send("Learn chess");

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { prompt: "Learn chess", userId: user.id } }),
    ).resolves.toMatchObject({ clarifications: [] });
  });

  it("follows the draft an answer made when the same answer is sent again, and refuses another", async () => {
    const user = await signInLearner();
    const pending = { choices: [], question: "What work do you do?" };

    const draft = await onboardingDraftFixture({
      understanding: { ...pending, status: "unclear" },
      userId: user.id,
    });

    const send = (answer: string) =>
      startGoalUnderstanding({
        answering: { answer, draftId: draft.id },
        goal: draft.prompt,
        language: "en",
      });

    const first = await send("Nurse");
    const again = await Promise.all([send("Nurse"), send(" Nurse ")]);

    expect(first).toMatchObject({ draft: { clarifications: [{ ...pending, answer: "Nurse" }] } });
    expect(again).toStrictEqual([first, first]);
    await expect(send("Pilot")).resolves.toStrictEqual({ status: "conflict" });
    await expect(countAssists(user.id)).resolves.toBe(1);
  });

  it("keeps a clarified interview and its answers on the confirmed goal", async () => {
    const user = await signInLearner();
    const prompt = "Study for a support role at Acme";

    const pending = {
      choices: ["Interview", "Starting there"],
      question: "What are you preparing for?",
    };

    const turns = [{ ...pending, answer: "Interview" }];

    const details = {
      breadth: "bounded",
      institution: "Acme",
      purpose: "interview",
      targetPosition: "Support engineer",
    };

    const draft = await onboardingDraftFixture({
      prompt,
      understanding: { ...pending, status: "unclear" },
      userId: user.id,
    });

    await goalUnderstandingFixture({
      goal: readingKey({ clarifications: turns, prompt }),
      result: {
        goals: [
          {
            ...details,
            countryDependent: false,
            kind: "learn",
            subject: "Developer support",
            subjectIsDiscipline: false,
            title: "Support interview",
          },
        ],
        route: "goals",
      },
      userId: user.id,
    });

    const result = await startGoalUnderstanding({
      answering: { answer: "Interview", draftId: draft.id },
      goal: prompt,
      language: "en",
    });

    if (result.status !== "understood" || result.draft.understanding?.status !== "goals") {
      throw new Error("Expected a saved interview card");
    }

    const goals = result.draft.understanding.goals.map((item) => item.draft);
    const created = await createPathGoals({ goals, timeZone: "UTC" });

    expect(created.status).toBe("created");

    const goal = foundRow(await db.query.goals.findFirst({ where: { userId: user.id } }));

    expect(goal).toMatchObject({ details, onboardingDraftId: result.draft.id, prompt });
    await expect(findGoalClarifications(goal)).resolves.toStrictEqual(turns);
  });

  it("keeps a question open until its answer is admitted", async () => {
    const guest = await useGuestOutOfHelp();
    const pending = { choices: [], question: "What work do you do?" };

    const draft = await onboardingDraftFixture({
      understanding: { ...pending, status: "unclear" },
      userId: guest.id,
    });

    const request = {
      answering: { answer: "Nurse", draftId: draft.id },
      goal: draft.prompt,
      language: "en",
    };

    await expect(startGoalUnderstanding(request)).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    await db
      .delete(tables.usageRecords)
      .where(matching.usageRecords({ kind: "assist", userId: guest.id }));

    await expect(startGoalUnderstanding(request)).resolves.toMatchObject({
      draft: { clarifications: [{ ...pending, answer: "Nurse" }] },
      status: "understanding",
    });
  });

  it("keeps a confirmed setup when a new reading is refused and releases it on admission", async () => {
    const guest = await useGuestOutOfHelp();
    const userId = guest.id;
    const draft = await onboardingDraftFixture({ userId });

    const goal = await goalFixture({
      details: { onboardingId: draft.id },
      planRevealedAt: null,
      userId,
    });

    const input = {
      goal: uniqueGoal("Learn chemistry"),
      language: "en",
      replacing: { draftId: draft.id, goalIds: [goal.id] },
    };

    const saved = () => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow);

    await expect(startGoalUnderstanding(input)).resolves.toStrictEqual(GUEST_OUT_OF_HELP);
    await expect(saved()).resolves.toMatchObject({ status: "active" });

    await db.delete(tables.usageRecords).where(matching.usageRecords({ kind: "assist", userId }));

    await expect(startGoalUnderstanding(input)).resolves.toMatchObject({ status: "understanding" });
    await expect(saved()).resolves.toMatchObject({ status: "archived" });
  });

  it("changes an earlier answer once the goals confirmed from it are released, never under a live one", async () => {
    const user = await signInLearner();
    const turn = { answer: "Interview", choices: ["Interview", "New job"], question: "What for?" };

    const draft = await onboardingDraftFixture({
      clarifications: [turn],
      prompt: uniqueGoal("Study for a support role at Acme"),
      userId: user.id,
    });

    const goal = await goalFixture({
      details: { onboardingId: draft.id },
      onboardingDraftId: draft.id,
      onboardingPlace: 0,
      userId: user.id,
    });

    const request = {
      answering: { answer: "New job", draftId: draft.id, turn: 0 },
      goal: draft.prompt,
      language: "en",
    };

    await expect(startGoalUnderstanding(request)).resolves.toStrictEqual({ status: "conflict" });

    await db.update(tables.goals).set({ status: "archived" }).where(eq(tables.goals.id, goal.id));

    await expect(startGoalUnderstanding(request)).resolves.toMatchObject({
      draft: { clarifications: [{ ...turn, answer: "New job" }] },
      status: "understanding",
    });
  });

  it("changes an earlier answer while the next question is still being read", async () => {
    const user = await signInLearner();
    const turn = { answer: "Nurse", choices: [], question: "What work do you do?" };

    const reading = await onboardingDraftFixture({
      clarifications: [turn],
      prompt: uniqueGoal("Get better at work"),
      status: "understanding",
      userId: user.id,
    });

    const send = (answering: { answer: string; turn?: number }) =>
      startGoalUnderstanding({
        answering: { ...answering, draftId: reading.id },
        goal: reading.prompt,
        language: "en",
      });

    await expect(send({ answer: "Pilot" })).resolves.toStrictEqual({ status: "conflict" });

    await expect(send({ answer: "Pilot", turn: 0 })).resolves.toMatchObject({
      draft: { clarifications: [{ ...turn, answer: "Pilot" }] },
      status: "understanding",
    });

    await expect(countDrafts(user.id)).resolves.toBe(2);
  });

  it("needs a session, which guests have", async () => {
    mockSession(null);

    await expect(
      startGoalUnderstanding({ goal: "quantum physics", language: "en" }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("understands words read today at once and keeps the card on the learner's draft", async () => {
    const user = await signInLearner({ guest: true });
    const goal = uniqueGoal("i want to understand quantum physics for work, 20 min a day");

    await goalUnderstandingFixture({
      goal,
      result: {
        goals: [
          {
            countryDependent: false,
            kind: "learn",
            level: "I studied it in college",
            ownLevel: "intermediate",
            purpose: "work",
            subject: "Quantum physics",
            subjectIsDiscipline: true,
            title: "Understand quantum physics",
          },
        ],
        route: "goals",
      },
      userId: user.id,
    });

    const flush = runDeferredWork();

    const result = await startGoalUnderstanding({
      goal,
      language: "en",
      timeZone: "America/Sao_Paulo",
    });

    expect(runUnderstandGoal).not.toHaveBeenCalled();
    await expect(countAssists(user.id)).resolves.toBe(0);
    expect(result.status).toBe("understood");

    await flush();

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Goal Classified",
        properties: {
          at: expect.any(Number),
          duration_ms: expect.any(Number),
          onboarding_id: expect.any(String),
          result: "learn",
        },
      }),
    );

    const draft = result.status === "understood" ? result.draft : null;

    expect(draft).toMatchObject({
      generationId: null,
      goalId: null,
      prompt: goal,
      status: "understood",
    });

    const understanding = draft?.understanding;

    if (understanding?.status !== "goals") {
      throw new Error("Expected goals");
    }

    expect(understanding).not.toHaveProperty("schedule");

    expect(understanding.goals[0]?.draft.details).toStrictEqual({
      answered: [],
      level: "intermediate",
      levelNote: "I studied it in college",
      onboardingId: draft?.id,
      purpose: "work",
      subject: "Quantum physics",
    });

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: foundRow(draft).id } }).then(foundRow),
    ).resolves.toMatchObject({
      language: "en",
      status: "understood",
      timeZone: "America/Sao_Paulo",
      understanding: {
        ...understanding,
        goals: understanding.goals.map(({ suggested: _suggested, ...view }) => view),
      },
      userId: user.id,
    });
  });

  it("reads the goal again when a cached card predates clarification", async () => {
    const user = await signInLearner();
    const goal = uniqueGoal("Learn biology with twenty minutes after work");

    await goalUnderstandingFixture({
      goal,
      result: { ...CACHED_READING, followUps: [] },
      userId: user.id,
    });

    const result = await startGoalUnderstanding({ goal, language: "en" });

    expect(result.status).toBe("understanding");
  });

  it("reads an answer again when it differs from one read today only by its accents", async () => {
    const user = await signInLearner();
    const prompt = uniqueGoal("Cozinhar como minha família");
    const pending = { choices: ["Avó", "Avô"], question: "Como quem?" };

    await goalUnderstandingFixture({
      goal: readingKey({ clarifications: [{ ...pending, answer: "avó" }], prompt }),
      result: CACHED_READING,
      userId: user.id,
    });

    const answer = async (text: string) => {
      const draft = await onboardingDraftFixture({
        prompt,
        understanding: { ...pending, status: "unclear" },
        userId: user.id,
      });

      const started = await startGoalUnderstanding({
        answering: { answer: text, draftId: draft.id },
        goal: prompt,
        language: "en",
      });

      return started.status;
    };

    await expect(answer("avô")).resolves.toBe("understanding");
    await expect(answer("avó")).resolves.toBe("understood");
  });

  it("keeps what an unnamed exam needs when reopening a cached reading", async () => {
    const user = await signInLearner({ guest: true });
    const goal = "Help me prepare for my exam on December 10";

    await goalUnderstandingFixture({
      goal,
      result: { choices: [], question: "Which exam are you taking?", route: "unclear" },
      userId: user.id,
    });

    await expect(startGoalUnderstanding({ goal, language: "en" })).resolves.toMatchObject({
      draft: {
        understanding: { choices: [], question: "Which exam are you taking?", status: "unclear" },
      },
      status: "understood",
    });

    expect(runUnderstandGoal).not.toHaveBeenCalled();
  });

  it("leaves dated study preferences off non-exam cards", async () => {
    const user = await signInLearner();
    const year = new Date().getUTCFullYear();
    const dates = [`${year + 2}-03-31`, `${year + 11}-03-31`];

    const words = dates.map((targetDate) => uniqueGoal(`learn quantum physics by ${targetDate}`));

    await Promise.all(
      dates.map((targetDate, index) =>
        goalUnderstandingFixture({
          goal: words[index] ?? "",
          result: {
            goals: [
              {
                countryDependent: false,
                kind: "learn",
                ownLevel: "none",
                purpose: "overview",
                subject: "Quantum physics",
                subjectIsDiscipline: true,
                targetDate,
                title: "Understand quantum physics",
              },
            ],
            route: "goals",
          },
          userId: user.id,
        }),
      ),
    );

    const results = await Promise.all(
      words.map((goal) => startGoalUnderstanding({ goal, language: "en", timeZone: "UTC" })),
    );

    expect(results.map(({ status }) => status)).toStrictEqual(["understood", "understood"]);

    const cards = results.map((result) => {
      const understanding = result.status === "understood" ? result.draft.understanding : null;
      return understanding?.status === "goals" ? understanding.goals[0]?.draft : null;
    });

    expect(cards.map((draft) => draft?.targetDate)).toStrictEqual([undefined, undefined]);
  });

  it("leaves words read today that name an exam to a run, counted like new words, without a model call here", async () => {
    const user = await signInLearner();
    const examName = `Test Exam ${randomUUID()}`;
    const goal = uniqueGoal("pass the exam in 2099");

    await goalUnderstandingFixture({
      goal,
      result: {
        goals: [
          {
            countryDependent: false,
            examName,
            examYear: 2099,
            kind: "exam",
            subject: examName,
            subjectIsDiscipline: false,
            title: "Pass it",
          },
        ],
        route: "goals",
      },
      userId: user.id,
    });

    const result = await startGoalUnderstanding({ goal, language: "en" });

    expect(result).toMatchObject({
      draft: { generationId: null, status: "understanding", understanding: null },
      status: "understanding",
    });

    expect(runUnderstandGoal).not.toHaveBeenCalled();
    expect(findExamDate).not.toHaveBeenCalled();
    await expect(countAssists(user.id)).resolves.toBe(1);
  });

  it("saves new words as a draft to read in a run, without calling the models here", async () => {
    const user = await signInLearner();
    const goal = uniqueGoal("learn organic chemistry");

    const result = await startGoalUnderstanding({
      goal,
      language: "pt",
      timeZone: "Europe/Berlin",
    });

    expect(runUnderstandGoal).not.toHaveBeenCalled();
    expect(classifyUnsafePrompt).not.toHaveBeenCalled();
    await expect(countAssists(user.id)).resolves.toBe(1);

    expect(result).toStrictEqual({
      draft: {
        activeGoalsLeft: 3,
        generationId: null,
        goalId: null,
        guide: null,
        id: expect.any(String),
        materialIntent: null,
        materialMissing: false,
        opening: null,
        prompt: goal,
        sources: [],
        status: "understanding",
        timeZone: "Europe/Berlin",
        understanding: null,
      },
      status: "understanding",
    });

    const draftId = result.status === "understanding" ? result.draft.id : "";

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: draftId } }).then(foundRow),
    ).resolves.toMatchObject({ language: "pt", runId: null });
  });

  it("asks a guest whose one goal is taken to create an account before anything is read", async () => {
    const guest = await signInLearner({ guest: true });
    await usageRecordsFixture({ count: 1, createdAt: new Date(), kind: "goal", userId: guest.id });
    const known = uniqueGoal("learn to bake bread");

    await goalUnderstandingFixture({
      goal: known,
      result: {
        goals: [
          {
            countryDependent: false,
            kind: "learn",
            subject: "Baking",
            subjectIsDiscipline: false,
            title: "Bake bread",
          },
        ],
        route: "goals",
      },
      userId: guest.id,
    });

    const refused = {
      limit: { limit: 1, period: "total", resource: "goal", tier: "guest" },
      status: "limitReached",
    };

    await expect(startGoalUnderstanding({ goal: known, language: "en" })).resolves.toStrictEqual(
      refused,
    );

    await expect(
      startGoalUnderstanding({ goal: uniqueGoal("learn welding"), language: "en" }),
    ).resolves.toStrictEqual(refused);

    await expect(countAssists(guest.id)).resolves.toBe(0);

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.userId, guest.id)),
    ).resolves.toBe(0);
  });

  it("still reads an account's new goal while another one is active", async () => {
    const user = await signInLearner();
    await usageRecordsFixture({ count: 1, createdAt: new Date(), kind: "goal", userId: user.id });

    const result = await startGoalUnderstanding({
      goal: uniqueGoal("learn welding"),
      language: "en",
    });

    expect(result.status).toBe("understanding");
  });

  it("keeps the learner's own material with the draft in the order sent, each once", async () => {
    const user = await signInLearner();

    const [slides, notes] = await Promise.all([
      uploadFixture({ title: "Cell cycle.pdf", userId: user.id }),
      uploadFixture({ title: "", userId: user.id }),
    ]);

    const result = await startGoalUnderstanding({
      goal: uniqueGoal("test on Friday"),
      language: "en",
      materialIntent: "exam",
      sourceIds: [notes.id, slides.id, notes.id],
    });

    const draft = result.status === "understanding" ? result.draft : null;

    expect(draft).toMatchObject({
      materialIntent: "exam",
      materialMissing: false,
      sources: [
        { id: notes.id, title: "" },
        { id: slides.id, title: "Cell cycle.pdf" },
      ],
      status: "understanding",
    });

    await expect(
      db.query.onboardingDrafts.findFirst({ where: { id: foundRow(draft).id } }).then(foundRow),
    ).resolves.toMatchObject({ materialIntent: "exam", sourceIds: [notes.id, slides.id] });

    await expect(countAssists(user.id)).resolves.toBe(1);
  });

  it("refuses material that isn't the learner's, naming it, before charging or saving anything", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    mockSession(user.id);
    const unknown = randomUUID();

    const [notes, theirs] = await Promise.all([
      uploadFixture({ title: "My notes", userId: user.id }),
      uploadFixture({ title: "Their notes", userId: other.id }),
    ]);

    await expect(
      startGoalUnderstanding({
        goal: uniqueGoal("test on Friday"),
        language: "en",
        materialIntent: "understand",
        sourceIds: [notes.id, theirs.id, unknown],
      }),
    ).resolves.toStrictEqual({ sourceIds: [theirs.id, unknown], status: "materialUnavailable" });

    await expect(countAssists(user.id)).resolves.toBe(0);

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("keeps an upload merged into a shared copy before the learner sent it", async () => {
    const user = await signInLearner();
    const { shared, upload } = await uploadWithSharedCopyFixture(user.id);
    await mergeIntoSharedCopy(upload);

    const result = await startGoalUnderstanding({
      goal: uniqueGoal("concurso TJ-CE"),
      language: "pt",
      materialIntent: "exam",
      sourceIds: [upload.id],
    });

    expect(result).toMatchObject({
      draft: { materialMissing: false, sources: [{ id: shared.id }] },
      status: "understanding",
    });
  });

  it("refuses another learner's merged upload, even when this learner reads the shared copy too", async () => {
    const [owner, learner] = await Promise.all([userFixture(), userFixture()]);
    const { shared, upload } = await uploadWithSharedCopyFixture(owner.id);
    await mergeIntoSharedCopy(upload);
    await learnerSourceFixture({ sourceId: shared.id, userId: learner.id });
    mockSession(learner.id);

    await expect(
      startGoalUnderstanding({
        goal: uniqueGoal("concurso TJ-CE"),
        language: "pt",
        sourceIds: [upload.id],
      }),
    ).resolves.toStrictEqual({ sourceIds: [upload.id], status: "materialUnavailable" });

    await expect(countAssists(learner.id)).resolves.toBe(0);
  });

  it("lists a photo with no text among the material, which the goal is created with", async () => {
    const user = await signInLearner();

    const [photo, notes] = await Promise.all([
      uploadFixture({ text: null, title: "board.jpg", userId: user.id }),
      uploadFixture({ title: "Notes", userId: user.id }),
    ]);

    const result = await startGoalUnderstanding({
      goal: uniqueGoal("learn biology"),
      language: "en",
      sourceIds: [photo.id, notes.id],
    });

    expect(result).toMatchObject({
      draft: { materialMissing: false, sources: [{ id: photo.id }, { id: notes.id }] },
    });
  });

  it("reads words sent with material in a run, even when the same words alone were read today", async () => {
    const user = await signInLearner();
    const goal = uniqueGoal("learn biology");
    const notes = await uploadFixture({ title: "Mitosis notes", userId: user.id });
    await goalUnderstandingFixture({ goal, result: CACHED_READING, userId: user.id });

    const result = await startGoalUnderstanding({ goal, language: "en", sourceIds: [notes.id] });

    expect(result).toMatchObject({
      draft: { materialIntent: null, sources: [{ id: notes.id }], status: "understanding" },
    });

    await expect(countAssists(user.id)).resolves.toBe(1);
  });

  it("asks a guest who used today's small AI calls to sign up, and still reads words known today", async () => {
    const guest = await useGuestOutOfHelp();
    const known = uniqueGoal("learn to cook rice");

    await goalUnderstandingFixture({
      goal: known,
      result: {
        goals: [
          {
            countryDependent: false,
            kind: "learn",
            subject: "Cooking",
            subjectIsDiscipline: false,
            title: "Cook rice",
          },
        ],
        route: "goals",
      },
      userId: guest.id,
    });

    await expect(
      startGoalUnderstanding({ goal: uniqueGoal("learn welding"), language: "en" }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.userId, guest.id)),
    ).resolves.toBe(0);

    await expect(startGoalUnderstanding({ goal: known, language: "en" })).resolves.toMatchObject({
      status: "understood",
    });
  });

  describe("the same words sent again while they're still being read", () => {
    it("reads words sent twice at once only once, from two tabs or a double send", async () => {
      const user = await signInLearner();
      const input = { goal: uniqueGoal("learn chess openings"), language: "en" };

      const [first, second] = await Promise.all([
        startGoalUnderstanding(input),
        startGoalUnderstanding(input),
      ]);

      expect(first.status).toBe("understanding");
      expect("draft" in second && second.draft.id).toBe("draft" in first && first.draft.id);
      await expect(countAssists(user.id)).resolves.toBe(1);
      await expect(countDrafts(user.id)).resolves.toBe(1);
    });

    it("follows the draft still being read when the words come again after a lost response", async () => {
      const user = await signInLearner();
      const goal = uniqueGoal("learn chess openings");

      const first = await startGoalUnderstanding({ goal, language: "en" });

      const again = await startGoalUnderstanding({
        goal: ` ${goal.toUpperCase()} `,
        language: "en",
      });

      expect(again).toStrictEqual(first);
      await expect(countAssists(user.id)).resolves.toBe(1);
      await expect(countDrafts(user.id)).resolves.toBe(1);
    });

    it("follows the draft once its reading is saved, before the draft is understood", async () => {
      const user = await signInLearner();
      const goal = uniqueGoal("learn chess openings");

      const first = await startGoalUnderstanding({ goal, language: "en" });

      await goalUnderstandingFixture({
        goal,
        result: {
          goals: [
            {
              countryDependent: false,
              kind: "learn",
              subject: "Chess",
              subjectIsDiscipline: false,
              title: "Chess",
            },
          ],
          route: "goals",
        },
        userId: user.id,
      });

      await expect(startGoalUnderstanding({ goal, language: "en" })).resolves.toStrictEqual(first);
      await expect(countDrafts(user.id)).resolves.toBe(1);
    });

    it("follows the same words only with the same material and choice", async () => {
      const user = await signInLearner();
      const goal = uniqueGoal("test on Friday");

      const [notes, slides] = await Promise.all([
        uploadFixture({ title: "Notes", userId: user.id }),
        uploadFixture({ title: "Slides", userId: user.id }),
      ]);

      const sent = { goal, language: "en", materialIntent: "exam" as const, sourceIds: [notes.id] };
      const first = await startGoalUnderstanding(sent);

      await expect(startGoalUnderstanding(sent)).resolves.toStrictEqual(first);

      const withSlides = await startGoalUnderstanding({
        ...sent,
        sourceIds: [notes.id, slides.id],
      });

      const toUnderstand = await startGoalUnderstanding({ ...sent, materialIntent: "understand" });
      const wordsAlone = await startGoalUnderstanding({ goal, language: "en" });

      const ids = [first, withSlides, toUnderstand, wordsAlone].map(
        (result) => "draft" in result && result.draft.id,
      );

      expect(new Set(ids).size).toBe(4);
      await expect(countDrafts(user.id)).resolves.toBe(4);
    });

    it("reads them again once their reading failed, and apart in another language", async () => {
      const user = await signInLearner();
      const goal = uniqueGoal("learn chess openings");

      await startGoalUnderstanding({ goal, language: "en" });

      await db
        .update(tables.onboardingDrafts)
        .set({ status: "failed" })
        .where(eq(tables.onboardingDrafts.userId, user.id));

      const retried = await startGoalUnderstanding({ goal, language: "en" });
      const inPortuguese = await startGoalUnderstanding({ goal, language: "pt" });

      expect(retried.status).toBe("understanding");
      expect(inPortuguese.status).toBe("understanding");
      await expect(countAssists(user.id)).resolves.toBe(3);
      await expect(countDrafts(user.id)).resolves.toBe(3);
    });
  });
});
