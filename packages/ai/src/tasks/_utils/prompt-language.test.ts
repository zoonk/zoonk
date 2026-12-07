import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendStoredScriptRule,
  fillPromptLanguages,
  getPromptLanguageName,
} from "./prompt-language";

describe(getPromptLanguageName, () => {
  it("falls back to localized language names for languages outside the app locale set", () => {
    expect(getPromptLanguageName({ language: "ar", userLanguage: "en" })).toBe("Arabic");
    expect(getPromptLanguageName({ language: "ar", userLanguage: "pt" })).toBe("Árabe");
  });

  it("names a country's variety in its own language", () => {
    expect(getPromptLanguageName({ language: "es", region: "AR" })).toBe("Español (Argentina)");
    expect(getPromptLanguageName({ language: "pt", region: "PT" })).toBe("Português (Portugal)");

    expect(getPromptLanguageName({ language: "en", region: "GB" })).toBe(
      "English (United Kingdom)",
    );
  });

  it("keeps the language's name without a country or for the one lessons teach", () => {
    expect(getPromptLanguageName({ language: "es", region: null })).toBe("Español de México");
    expect(getPromptLanguageName({ language: "es", region: "MX" })).toBe("Español de México");
    expect(getPromptLanguageName({ language: "en", region: "US" })).toBe("US English");
  });

  it("keeps the language's name for a country that doesn't speak it", () => {
    expect(getPromptLanguageName({ language: "en", region: "FR" })).toBe("US English");
    expect(getPromptLanguageName({ language: "pt", region: "DE" })).toBe("Português Brasileiro");
  });
});

describe(fillPromptLanguages, () => {
  it("names both languages wherever the prompt mentions them", () => {
    expect(
      fillPromptLanguages({
        learnerLanguage: "en",
        targetLanguage: "es",
        template:
          "Talk in {{TARGET_LANGUAGE}}. Title in {{LEARNER_LANGUAGE}}, label in {{TARGET_LANGUAGE}}.",
      }),
    ).toBe("Talk in Español de México. Title in US English, label in Español de México.");
  });

  it("names the variety of the country the learner's content is written for", () => {
    expect(
      fillPromptLanguages({
        learnerLanguage: "en",
        learnerRegion: "CA",
        template: "Write in {{LEARNER_LANGUAGE}}.",
      }),
    ).toBe("Write in English (Canada).");
  });

  it("names only the learner's language when nothing is practiced", () => {
    expect(
      fillPromptLanguages({ learnerLanguage: "pt", template: "Answer in {{LEARNER_LANGUAGE}}." }),
    ).toBe("Answer in Português Brasileiro.");
  });
});

describe(appendStoredScriptRule, () => {
  it("adds the rule to write only the stored script for Serbian", () => {
    const prompt = appendStoredScriptRule({ targetLanguage: "sr", template: "Write a lesson." });

    expect(prompt).toContain("Write all {{TARGET_LANGUAGE}} in Cyrillic");
    expect(prompt).toContain("Њујорк");
    expect(prompt).toContain("shows Latin letters to learners who want them");
  });

  it("leaves a language written in one script as it is", () => {
    expect(appendStoredScriptRule({ targetLanguage: "ru", template: "Write a lesson." })).toBe(
      "Write a lesson.",
    );
  });
});

describe("the stored-script rule in filled prompts", () => {
  it("reaches every prompt that writes Serbian, and lets a tutor answer about the letters", () => {
    const template = "Teach {{TARGET_LANGUAGE}}.";

    expect(
      fillPromptLanguages({ learnerLanguage: "en", targetLanguage: "sr", template }),
    ).toContain("Write all Serbian in Cyrillic, including Serbian words");

    expect(
      fillPromptLanguages({
        learnerLanguage: "en",
        letters: "teach",
        targetLanguage: "sr",
        template,
      }),
    ).toBe("Teach Serbian.");

    const tutor = fillPromptLanguages({
      learnerLanguage: "en",
      letters: "onRequest",
      targetLanguage: "sr",
      template,
    });

    expect(tutor).toContain("when the learner asks about the letters");
    expect(tutor).not.toContain("Never teach");

    expect(fillPromptLanguages({ learnerLanguage: "en", targetLanguage: "ru", template })).toBe(
      "Teach Russian.",
    );
  });
});

const TASKS_DIR = path.join(import.meta.dirname, "..");

const SECOND_LANGUAGE =
  /\{\{(?:TARGET|LEARNER)_LANGUAGE\}\}|`(?:TARGET|PRACTICED|SCRIPT|LEARNER|FEEDBACK)_LANGUAGE`/u;

const LANGUAGE_INPUT = /`[A-Z_]*LANGUAGE[A-Z_]*`/u;

function promptsPointingAtALanguageInput(): string[] {
  return readdirSync(TASKS_DIR, { encoding: "utf8", recursive: true })
    .filter((file) => file.endsWith(".prompt.md"))
    .filter((file) => {
      const prompt = readFileSync(path.join(TASKS_DIR, file), "utf8");
      return SECOND_LANGUAGE.test(prompt) && LANGUAGE_INPUT.test(prompt);
    })
    .map((file) => file.split(path.sep).join("/"))
    .toSorted();
}

describe("prompts with two languages", () => {
  it("name each language instead of pointing at a language input", () => {
    expect(promptsPointingAtALanguageInput()).toStrictEqual([]);
  });
});
