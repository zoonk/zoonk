import { describe, expect, it } from "vitest";
import {
  assertIdentityKeyScope,
  buildChapterIdentityKey,
  buildImageReuseKey,
  buildLessonIdentityKey,
  buildSetupSkillIdentityKey,
  buildSkillIdentityKey,
  buildSourceIdentityKey,
  isSetupSkillIdentityKey,
  normalizeIdentityText,
  scopeIdentityKey,
} from "./identity-key";

describe(normalizeIdentityText, () => {
  it("ignores case, accents, spacing and punctuation", () => {
    expect(normalizeIdentityText("  Regra de Três! ")).toBe("regra-de-tres");
    expect(normalizeIdentityText("regra   de tres")).toBe("regra-de-tres");
  });

  it("keeps letters and numbers from any script", () => {
    expect(normalizeIdentityText("日本語 N5")).toBe("日本語-n5");
    expect(normalizeIdentityText("Python 3.12")).toBe("python-3-12");
  });

  it("spells out the symbols that name languages and notes, and only those", () => {
    expect(normalizeIdentityText("C++")).toBe("c-plus-plus");
    expect(normalizeIdentityText("C#")).toBe("c-sharp");
    expect(normalizeIdentityText("F# and C# major")).toBe("f-sharp-and-c-sharp-major");
    expect(normalizeIdentityText("#1 tips")).toBe("1-tips");
    expect(normalizeIdentityText("Learn C programming")).toBe("learn-c-programming");
  });
});

describe(buildSkillIdentityKey, () => {
  it("gives equivalent names one key and keeps target languages apart", () => {
    expect(buildSkillIdentityKey({ name: "Calculate a Percentage", targetLanguage: null })).toBe(
      buildSkillIdentityKey({ name: "calculate a percentage.", targetLanguage: null }),
    );

    expect(buildSkillIdentityKey({ name: "Conjugate ser", targetLanguage: "es" })).not.toBe(
      buildSkillIdentityKey({ name: "Conjugate ser", targetLanguage: "pt" }),
    );
  });

  it("never gives C, C++ and C# skills one key", () => {
    const keys = [
      "Write simple C programs",
      "Write simple C++ programs",
      "Write simple C# programs",
    ].map((name) => buildSkillIdentityKey({ name, targetLanguage: null }));

    expect(new Set(keys).size).toBe(3);
  });
});

describe(isSetupSkillIdentityKey, () => {
  it("tells setup skills apart, shared or private", () => {
    const setupKey = buildSetupSkillIdentityKey({ system: "windows", tool: "Python" });

    expect(isSetupSkillIdentityKey(setupKey)).toBe(true);

    expect(isSetupSkillIdentityKey(scopeIdentityKey({ key: setupKey, ownerId: "user-1" }))).toBe(
      true,
    );

    expect(
      isSetupSkillIdentityKey(
        buildSkillIdentityKey({ name: "Set up Python", targetLanguage: null }),
      ),
    ).toBe(false);

    expect(
      isSetupSkillIdentityKey(buildSkillIdentityKey({ name: "setup", targetLanguage: "en" })),
    ).toBe(false);
  });
});

describe(buildLessonIdentityKey, () => {
  it("is the same for the same skills in any order or repetition", () => {
    const first = buildLessonIdentityKey({
      courseId: "course",
      level: "beginner",
      skillIds: ["b", "a", "b"],
      targetLanguage: null,
    });

    expect(first).toBe(
      buildLessonIdentityKey({
        courseId: "course",
        level: "beginner",
        skillIds: ["a", "b"],
        targetLanguage: null,
      }),
    );

    expect(first).toBe("beginner::course:a+b");
  });

  it("separates levels and courses, and requires a skill", () => {
    const lesson = { courseId: "course", skillIds: ["a"], targetLanguage: null };

    expect(buildLessonIdentityKey({ ...lesson, level: "advanced" })).not.toBe(
      buildLessonIdentityKey({ ...lesson, level: "beginner" }),
    );

    expect(buildLessonIdentityKey({ ...lesson, courseId: "other", level: "beginner" })).not.toBe(
      buildLessonIdentityKey({ ...lesson, level: "beginner" }),
    );

    expect(buildLessonIdentityKey({ ...lesson, courseId: null, level: "overview" })).toBe(
      "overview:::a",
    );

    expect(() => buildLessonIdentityKey({ ...lesson, level: "beginner", skillIds: [] })).toThrow(
      "at least one skill",
    );
  });

  it("tells apart lessons that split one skill set by their normalized titles", () => {
    const lesson = { courseId: "course", level: "beginner", skillIds: ["a"], targetLanguage: null };
    const byDeclaration = buildLessonIdentityKey({ ...lesson, title: "Lançamento por declaração" });

    expect(byDeclaration).toBe("beginner::course:a:lancamento-por-declaracao");

    expect(buildLessonIdentityKey({ ...lesson, title: "lançamento  por declaração!" })).toBe(
      byDeclaration,
    );

    expect(buildLessonIdentityKey({ ...lesson, title: "Lançamento de ofício" })).not.toBe(
      byDeclaration,
    );

    expect(buildLessonIdentityKey({ ...lesson, title: null })).toBe(buildLessonIdentityKey(lesson));
  });
});

describe(buildChapterIdentityKey, () => {
  it("combines level, target language, course and the normalized title", () => {
    expect(
      buildChapterIdentityKey({
        courseId: "course",
        level: "overview",
        targetLanguage: "ja",
        title: "Hiragana Básico",
      }),
    ).toBe("overview:ja:course:hiragana-basico");
  });

  it("never gives the same title in another course the same key", () => {
    const chapter = { level: "beginner", targetLanguage: null, title: "Tema e informações" };

    expect(buildChapterIdentityKey({ ...chapter, courseId: "portuguese" })).not.toBe(
      buildChapterIdentityKey({ ...chapter, courseId: "foreign-reading" }),
    );
  });

  it("replaces keys too long for an index with their hash", () => {
    const key = buildChapterIdentityKey({
      courseId: "course",
      level: "beginner",
      targetLanguage: null,
      title: "word ".repeat(100),
    });

    expect(key).toMatch(/^sha256:[0-9a-f]{40}$/u);
  });
});

describe(buildSourceIdentityKey, () => {
  it("treats links to the same document as one source", () => {
    const canonical = buildSourceIdentityKey({
      contentHash: null,
      url: "https://www.gov.br/inep/edital?year=2026&utm_source=news#section",
    });

    expect(canonical).toBe("gov.br/inep/edital?year=2026");

    expect(
      buildSourceIdentityKey({ contentHash: null, url: "http://gov.br/inep/edital/?year=2026" }),
    ).toBe(canonical);
  });

  it("identifies uploads by content hash", () => {
    expect(buildSourceIdentityKey({ contentHash: "abc", url: null })).toBe("upload:abc");
    expect(() => buildSourceIdentityKey({ contentHash: null, url: null })).toThrow("URL");
  });
});

describe(buildImageReuseKey, () => {
  it("tells apart scenes that differ only in a sign, and each canvas and label language", () => {
    const scene = {
      alt: "A dot at (1, 1)",
      canvas: "landscape" as const,
      language: null,
      prompt: "A dot labeled (1, 1)",
    };

    const key = buildImageReuseKey(scene);

    expect(buildImageReuseKey({ ...scene, prompt: "A dot labeled (−1, 1)" })).not.toBe(key);
    expect(buildImageReuseKey({ ...scene, alt: "A dot at (1, 2)" })).not.toBe(key);
    expect(key).toMatch(/^image:any:/u);
    expect(buildImageReuseKey({ ...scene, language: "pt" })).not.toBe(key);
    expect(buildImageReuseKey({ ...scene, canvas: "square" })).toMatch(/^image:square:any:/u);
  });
});

describe(scopeIdentityKey, () => {
  it("puts private keys in their owner's key space", () => {
    expect(scopeIdentityKey({ key: "beginner::a", ownerId: null })).toBe("beginner::a");

    expect(scopeIdentityKey({ key: "beginner::a", ownerId: "user-1" })).toBe(
      "private:user-1:beginner::a",
    );
  });
});

describe(assertIdentityKeyScope, () => {
  it("rejects keys from another key space", () => {
    const privateKey = scopeIdentityKey({ key: "beginner::a", ownerId: "user-1" });

    expect(() => assertIdentityKeyScope({ key: privateKey, ownerId: "user-1" })).not.toThrow();
    expect(() => assertIdentityKeyScope({ key: "beginner::a", ownerId: null })).not.toThrow();
    expect(() => assertIdentityKeyScope({ key: privateKey, ownerId: null })).toThrow("key space");
    expect(() => assertIdentityKeyScope({ key: privateKey, ownerId: "user-2" })).toThrow();
    expect(() => assertIdentityKeyScope({ key: "beginner::a", ownerId: "user-1" })).toThrow();
  });
});
