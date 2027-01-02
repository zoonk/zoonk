import { describe, expect, it } from "vitest";
import { schoolSettingsSchema } from "../schools/school-settings";
import { findSignedQuestions, findSigning } from "./find-signing";

const settings = schoolSettingsSchema.parse({});
const inBrazil = { place: "BR-SP", settings };
const LIBRAS = { name: "Libras", translator: "vlibras" };

describe(findSigning, () => {
  it("signs only the language its translator reads, where a country has one", () => {
    expect(findSigning({ language: "pt-BR", school: inBrazil })).toStrictEqual(LIBRAS);
    expect(findSigning({ language: "en", school: inBrazil })).toBeNull();
    expect(findSigning({ language: "pt", school: { place: "US-TX", settings } })).toBeNull();
  });
});

describe(findSignedQuestions, () => {
  it("never sends a question its teacher wrote, which may name a child", () => {
    const bank = { id: "bank", itemId: "0198f1a0-0000-7000-8000-000000000001", language: "pt" };
    const typed = { id: "typed", itemId: null, language: "pt" };

    expect(findSignedQuestions({ questions: [bank, typed], school: inBrazil })).toStrictEqual({
      questionIds: ["bank"],
      signing: LIBRAS,
    });

    expect(findSignedQuestions({ questions: [typed], school: inBrazil })).toBeNull();
  });
});
