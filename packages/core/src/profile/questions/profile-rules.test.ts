import { type Goal } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseProfileAnswer } from "./profile-answer-normalization";
import { normalizeProfileFavorites, splitProfileFavorites } from "./profile-favorites";
import { PROFILE_CONTENT } from "./profile-options";
import { profileAnswerInputSchema } from "./profile-question-contract";
import { PROFILE_QUESTIONS, getProfileSteps } from "./profile-question-rules";
import { toProfileFacts } from "./profile-statements";

const goal: Pick<Goal, "details" | "kind" | "language" | "planRevealedAt" | "replacesGoalId"> = {
  details: {},
  kind: "learn",
  language: "pt",
  planRevealedAt: null,
  replacesGoalId: null,
};

describe("profile steps", () => {
  it("keeps order, memory gates, answered versions and per-onboarding skips", () => {
    expect(getProfileSteps({ answered: {}, goal, memoryEnabled: true })).toStrictEqual([
      "addressForm",
      "work",
      "studies",
      "watch",
      "listen",
      "play",
      "read",
      "activities",
      "tools",
      "conditions",
      "learningSupport",
    ]);

    expect(getProfileSteps({ answered: {}, goal, memoryEnabled: false })).toStrictEqual([
      "addressForm",
      "conditions",
      "learningSupport",
    ]);

    expect(
      getProfileSteps({
        answered: { watch: 0, work: 1 },
        goal: { ...goal, details: { answered: ["tools"] } },
        memoryEnabled: true,
      }),
    ).toStrictEqual(PROFILE_QUESTIONS.filter((id) => id !== "work" && id !== "tools"));
  });

  it.each(["pt"])("asks how to address the learner first when the app speaks %s", (language) => {
    expect(
      getProfileSteps({ answered: {}, goal: { ...goal, language }, memoryEnabled: true })[0],
    ).toBe("addressForm");
  });

  it.each(["en"])("leaves the address question to Settings when the app speaks %s", (language) => {
    expect(
      getProfileSteps({ answered: {}, goal: { ...goal, language }, memoryEnabled: true }),
    ).toStrictEqual(PROFILE_QUESTIONS.filter((question) => question !== "addressForm"));
  });

  it.each([
    { kind: "explain" as const },
    { kind: "language" as const },
    { replacesGoalId: "previous" },
    { planRevealedAt: new Date() },
  ])("asks nothing for a goal past setup or a language: %j", (overrides) => {
    expect(
      getProfileSteps({ answered: {}, goal: { ...goal, ...overrides }, memoryEnabled: true }),
    ).toStrictEqual([]);
  });
});

describe("profile statements", () => {
  it("preserves favorites order and deduplicates every supported separator", async () => {
    expect(splitProfileFavorites(" Star Trek; Fringe、STAR TREK，Dragon Ball\n ")).toStrictEqual([
      "Star Trek",
      "Fringe",
      "Dragon Ball",
    ]);

    await fc.assert(
      fc.property(fc.array(fc.string()), (items) => {
        const result = splitProfileFavorites(items.join(";"));

        expect(result.every((item) => item.length > 0 && item.trim() === item)).toBe(true);
        expect(new Set(result.map((item) => item.toLowerCase())).size).toBe(result.length);
        expect(splitProfileFavorites(result.join(";"))).toStrictEqual(result);

        const canonical = normalizeProfileFavorites(items.join(";"));

        expect(normalizeProfileFavorites(canonical)).toBe(canonical);

        const parsed = parseProfileAnswer({ answer: { favorites: canonical }, question: "watch" });

        expect(Boolean(parsed)).toBe(canonical.length > 0 && canonical.length <= 120);

        const source = items
          .join(";")
          .split(/[,;、，\r\n]/u)
          .map((item) => item.trim())
          .filter(Boolean);

        expect(result.map((item) => source.indexOf(item))).toStrictEqual(
          result.map((item) => source.indexOf(item)).toSorted((a, b) => a - b),
        );
      }),
    );
  });

  it.each(SUPPORTED_LOCALES)(
    "says a learner in middle or high school is there, not that they studied it, in %s",
    (locale) => {
      const statement = (subject: string | null) =>
        toProfileFacts({
          ...profileAnswerInputSchema.parse({
            answer: { studies: [{ field: "school", subject }] },
            question: "studies",
          }),
          locale,
        })[0]?.statement;

      const templates = PROFILE_CONTENT[locale].templates.studies;

      expect(statement(null)).toBe(templates?.school);

      expect(statement("9th grade")).toBe(
        templates?.schoolWithSubject?.replace("{subject}", "9th grade"),
      );
    },
  );

  it.each([
    { answer: { job: "developer", status: "student" }, question: "work" },
    { answer: { studies: [{ field: "other" }] }, question: "studies" },
    { answer: { conditions: [{ condition: "other" }], consented: true }, question: "conditions" },
    { answer: { declined: true, favorites: "Star Trek" }, question: "watch" },
    { answer: { picks: ["notAnOption"] }, question: "watch" },
    { answer: {}, question: "addressForm" },
    { answer: { declined: true, form: "feminine" }, question: "addressForm" },
    { answer: { form: "elu" }, question: "addressForm" },
  ])("refuses invalid content: %j", (input) => expect(parseProfileAnswer(input)).toBeNull());
});
