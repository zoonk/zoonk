import { describe, expect, it, vi } from "vitest";
import { buildSkillGraphSystemPrompt } from "./skill-graph-system-prompt";

// The real instructions: every goal's prompt must mention only the inputs its user prompt sends.
vi.mock("./skill-graph.prompt.md", async () => {
  const { readFileSync } = await import("node:fs");
  return { default: readFileSync(new URL("skill-graph.prompt.md", import.meta.url), "utf8") };
});

const KIND_INPUTS = {
  exam: ["`EXAM_BLUEPRINT`", "`SECTION`"],
  language: ["The language being learned:"],
  learn: ["`PURPOSE`"],
} as const;

const GOAL_KINDS = ["exam", "language", "learn"] as const;

describe(buildSkillGraphSystemPrompt, () => {
  it.each(GOAL_KINDS)("gives a %s goal its own inputs and none of the other kinds'", (goalKind) => {
    const prompt = buildSkillGraphSystemPrompt({ goalKind, language: "en" });

    const others = GOAL_KINDS.filter((kind) => kind !== goalKind).flatMap(
      (kind) => KIND_INPUTS[kind],
    );

    expect(KIND_INPUTS[goalKind].every((input) => prompt.includes(input))).toBe(true);
    expect(others.filter((input) => prompt.includes(input))).toStrictEqual([]);
    expect(prompt).not.toContain("`LESSON_BUDGET`");
    expect(prompt).not.toContain("**the learner's own material:**");
    expect(prompt).not.toContain("{{");
  });

  it("names the learner's language and the one a language goal learns", () => {
    const prompt = buildSkillGraphSystemPrompt({
      goalKind: "language",
      language: "pt",
      targetLanguage: "en",
    });

    expect(prompt).toContain("The learner's language: Português Brasileiro.");
    expect(prompt).toContain("The language being learned: US English.");
  });

  it("writes only a country's own courses in its variety, so shared courses keep the language's", () => {
    const portugal = buildSkillGraphSystemPrompt({
      country: "PT",
      goalKind: "exam",
      language: "pt",
    });

    expect(portugal).toContain("The learner's language: Português Brasileiro.");

    expect(portugal).toContain(
      "The goal's country writes Português Brasileiro its own way: Português (Portugal).",
    );

    expect(portugal).not.toContain("{{");

    for (const country of ["BR", "US", null]) {
      expect(
        buildSkillGraphSystemPrompt({ country, goalKind: "exam", language: "pt" }),
      ).not.toContain("its own way");
    }
  });

  it("points a language goal without a known language at the goal", () => {
    const prompt = buildSkillGraphSystemPrompt({ goalKind: "language", language: "en" });

    expect(prompt).toContain("The language being learned: the language GOAL names.");
  });

  it("adds the material and lesson budget rules only to a test from the learner's own material", () => {
    const prompt = buildSkillGraphSystemPrompt({
      goalKind: "exam",
      hasMaterial: true,
      language: "en",
      lessonBudget: 15,
    });

    expect(prompt).toContain("**the learner's own material:**");
    expect(prompt).toContain("When `LESSON_BUDGET` is given");
    expect(prompt).toContain("(with `LESSON_BUDGET`, in a skill of its own)");
  });

  it("gives only a learn goal with a band the rules for writing that one band", () => {
    const banded = buildSkillGraphSystemPrompt({
      courseLevel: "beginner",
      goalKind: "learn",
      language: "en",
    });

    const whole = buildSkillGraphSystemPrompt({ goalKind: "learn", language: "en" });

    const exam = buildSkillGraphSystemPrompt({
      courseLevel: "beginner",
      goalKind: "exam",
      language: "en",
    });

    expect(banded).toContain("`COURSE_LEVEL`");
    expect(banded).toContain("# One band");
    expect(whole).not.toContain("COURSE_LEVEL");
    expect(exam).not.toContain("COURSE_LEVEL");
  });

  it("tells only a product goal how to title and fill the product's course", () => {
    const product = { brand: "Acme", courseTitle: "Gizmo", name: "Gizmo" };
    const withProduct = buildSkillGraphSystemPrompt({ goalKind: "learn", language: "en", product });
    const without = buildSkillGraphSystemPrompt({ goalKind: "learn", language: "en" });

    for (const input of ["`PRODUCT`", "`PRODUCT_COURSE`"]) {
      expect(withProduct).toContain(input);
      expect(without).not.toContain(input);
    }

    expect(withProduct).not.toContain("{{");
  });

  it.each(["none", "basic"] as const)(
    "adds subject-first rules for a deep beginner at %s",
    (ownLevel) => {
      const prompt = buildSkillGraphSystemPrompt({
        goalKind: "learn",
        language: "en",
        ownLevel,
        purpose: "deep",
      });

      expect(prompt).toContain("Build a progression of subject capabilities");
      expect(prompt).not.toContain("{{");
    },
  );

  it.each([
    { ownLevel: "advanced", purpose: "deep" },
    { ownLevel: "none", purpose: "work" },
    { ownLevel: "none", purpose: "careerChange" },
    { ownLevel: "none", purpose: "refresh" },
    { hasMaterial: true, ownLevel: "none", purpose: "deep" },
  ] as const)("keeps the subject-first rules out of other learning paths: %j", (params) => {
    const prompt = buildSkillGraphSystemPrompt({ goalKind: "learn", language: "en", ...params });

    expect(prompt).not.toContain("Build a progression of subject capabilities");
    expect(prompt).not.toContain("{{");
  });

  it.each([undefined, "deep", "overview", "work"] as const)(
    "gives a bounded learn goal its own path in place of the field's, purpose %s",
    (purpose) => {
      const prompt = buildSkillGraphSystemPrompt({
        breadth: "bounded",
        courseLevel: "beginner",
        goalKind: "learn",
        language: "en",
        ownLevel: "none",
        purpose,
      });

      expect(prompt).toContain("phase 1 already answers what `GOAL` asks in a simple case");
      expect(prompt).toContain("- `supporting`: true for a skill");
      expect(prompt).not.toContain("COURSE_LEVEL");
      expect(prompt).not.toContain("the full path to real mastery");
      expect(prompt).not.toContain("With `none`, start from what an adult knows");
      expect(prompt).not.toContain("Build a progression of subject capabilities");
      expect(prompt).not.toContain("{{");
    },
  );

  it.each([
    { hasMaterial: true },
    { product: { brand: "Acme", courseTitle: "Gizmo", name: "Gizmo" } },
    { purpose: "careerChange" },
  ] as const)("keeps the field's path for a bounded goal with %j", (params) => {
    const prompt = buildSkillGraphSystemPrompt({
      breadth: "bounded",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      ...params,
    });

    expect(prompt).toContain("the full path to real mastery");
    expect(prompt).not.toContain("- `supporting`: true for a skill");
    expect(prompt).not.toContain("{{");
  });
});
