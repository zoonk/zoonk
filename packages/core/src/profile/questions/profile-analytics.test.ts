import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockSession } from "../../_test-utils/mock-session";
import { trackServerEvent } from "../../analytics/server";
import { answerOnboardingQuestion } from "../../view-models/onboarding/answer-onboarding-question";
import { answerProfileQuestion } from "./answer-profile-question";
import { profileAnswerInputSchema } from "./profile-question-contract";

async function learner() {
  const user = await userFixture();
  mockSession(user.id);
  return user;
}

function events(name: string) {
  return vi
    .mocked(trackServerEvent)
    .mock.calls.map(([event]) => event)
    .filter((event) => event.name === name);
}

function save(input: unknown) {
  return answerProfileQuestion({ input: profileAnswerInputSchema.parse(input), locale: "en" });
}

const CASES = [
  {
    input: {
      answer: { favorites: "PRIVATE favorite", picks: ["sciFi", "anime", "anime"] },
      question: "watch",
    },
    properties: { options: ["anime", "sciFi"], picks: 2, typedText: true },
  },
  {
    input: {
      answer: { studies: [{ field: "media", subject: "PRIVATE subject" }, { field: "business" }] },
      question: "studies",
    },
    properties: { options: ["business", "media"], picks: 2, typedText: true },
  },
  {
    input: { answer: { job: "PRIVATE job", status: "work" }, question: "work" },
    properties: { picks: 1, typedText: true },
  },
] as const;

describe("profile write analytics", () => {
  it("reports counts without exposing personalized tool ids or entered names", async () => {
    const user = await learner();
    await learningProfileFixture({ suggestedTools: ["PRIVATE suggestion"], userId: user.id });
    const flush = runDeferredWork();

    await save({
      answer: { favorites: "PRIVATE tool", picks: ["PRIVATE suggestion"] },
      question: "tools",
    });

    await flush();

    expect(events("Profile Question Saved")).toMatchObject([
      { properties: { options: [], picks: 1, question: "tools", typedText: true } },
    ]);

    expect(JSON.stringify(vi.mocked(trackServerEvent).mock.calls)).not.toContain("PRIVATE");
  });

  it.each(CASES)(
    "sends only counts and allowed option ids for $input.question in settings",
    async ({ input, properties }) => {
      const user = await learner();
      const flush = runDeferredWork();

      await expect(
        answerProfileQuestion({ input: profileAnswerInputSchema.parse(input), locale: "en" }),
      ).resolves.toMatchObject({ status: "saved" });

      await flush();

      expect(events("Profile Question Saved")).toStrictEqual([
        expect.objectContaining({
          distinctId: user.id,
          properties: {
            from: "settings",
            outcome: "answered",
            question: input.question,
            ...properties,
          },
        }),
      ]);

      expect(JSON.stringify(vi.mocked(trackServerEvent).mock.calls)).not.toContain("PRIVATE");
      expect(events("Onboarding Progressed")).toStrictEqual([]);
    },
  );

  it.each([
    {
      input: {
        answer: {
          conditions: [{ condition: "other", note: "PRIVATE condition" }],
          consented: true,
        },
        question: "conditions",
      },
      properties: { question: "conditions" },
    },
    {
      input: {
        answer: { needs: ["shorterDays"], note: "PRIVATE support", soundEffects: false },
        question: "learningSupport",
      },
      properties: { outcome: "answered", question: "learningSupport" },
    },
    {
      input: { answer: { form: "feminine" }, question: "addressForm" },
      properties: { outcome: "answered", question: "addressForm" },
    },
  ])("omits sensitive answer details from $input.question", async ({ input, properties }) => {
    await learner();
    const flush = runDeferredWork();
    await answerProfileQuestion({ input: profileAnswerInputSchema.parse(input), locale: "en" });
    await flush();

    expect(events("Profile Question Saved")).toStrictEqual([
      expect.objectContaining({ properties: { from: "settings", ...properties } }),
    ]);

    expect(JSON.stringify(vi.mocked(trackServerEvent).mock.calls)).not.toMatch(
      /PRIVATE|shorterDays|noSoundEffects|feminine/u,
    );
  });

  it("tracks an onboarding decline and its question once across resends", async () => {
    const user = await learner();
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });
    const flush = runDeferredWork();

    const request = {
      goalId: goal.id,
      input: profileAnswerInputSchema.parse({ answer: { declined: true }, question: "watch" }),
    } as const;

    await answerOnboardingQuestion(request);
    await answerOnboardingQuestion(request);
    await flush();

    expect(events("Profile Question Saved")).toStrictEqual([
      expect.objectContaining({
        properties: {
          from: "onboarding",
          options: [],
          outcome: "declined",
          picks: 0,
          question: "watch",
          typedText: false,
        },
      }),
    ]);

    expect(events("Onboarding Progressed")).toStrictEqual([
      expect.objectContaining({
        properties: expect.objectContaining({
          goal_id: goal.id,
          question: "watch",
          stage: "question_answered",
        }),
      }),
    ]);
  });

  it("counts only remaining questions for Skip all and does not count its replay", async () => {
    const user = await learner();

    const goal = await goalFixture({
      details: { answered: ["tools"] },
      planRevealedAt: null,
      userId: user.id,
    });

    await prisma.profileAnswer.create({
      data: {
        answeredAt: new Date(),
        outcome: "answered",
        question: "watch",
        userId: user.id,
        version: 1,
      },
    });

    const flush = runDeferredWork();

    const request = {
      goalId: goal.id,
      input: { forever: false, question: "skipProfile" },
    } as const;

    await answerOnboardingQuestion(request);
    await answerOnboardingQuestion(request);
    await flush();

    expect(events("Profile Questions Skipped")).toStrictEqual([
      expect.objectContaining({ properties: { remaining: 8 } }),
    ]);

    expect(events("Profile Question Saved")).toStrictEqual([]);
  });

  it("respects the usage-data choice for saves and bulk skips", async () => {
    const user = await learner();

    const [goal] = await Promise.all([
      goalFixture({ planRevealedAt: null, userId: user.id }),
      learningProfileFixture({ shareUsageData: false, userId: user.id }),
    ]);

    const flush = runDeferredWork();

    await answerProfileQuestion({
      input: profileAnswerInputSchema.parse({ answer: { picks: ["anime"] }, question: "watch" }),
      locale: "en",
    });

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: { forever: false, question: "skipProfile" },
    });

    await flush();

    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});
