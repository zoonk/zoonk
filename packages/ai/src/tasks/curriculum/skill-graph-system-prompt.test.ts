import { describe, expect, it } from "vitest";
import { buildSkillGraphSystemPrompt } from "./skill-graph-system-prompt";

describe(buildSkillGraphSystemPrompt, () => {
  it("tells an exam graph about LIBRARY_COURSES only when other exams' courses are listed", () => {
    const listed = buildSkillGraphSystemPrompt({
      goalKind: "exam",
      language: "pt",
      libraryCourses: [{ skills: [], title: "Direito Constitucional" }],
    });

    const unlisted = buildSkillGraphSystemPrompt({ goalKind: "exam", language: "pt" });

    expect(listed).toContain("`LIBRARY_COURSES`");
    expect(unlisted).not.toContain("LIBRARY_COURSES");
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
});
