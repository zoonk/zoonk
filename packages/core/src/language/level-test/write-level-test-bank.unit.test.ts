import { writtenLevel } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { generateLevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank";
import { describe, expect, it, vi } from "vitest";
import { writeLevelTestBankPart } from "./write-level-test-bank";

// Replay the writer’s output without a paid generation.
vi.mock("@zoonk/ai/tasks/language/level-test-bank");

describe(writeLevelTestBankPart, () => {
  it("keeps German letters in placement and confirmation questions without merging answer choices", async () => {
    const written = writtenLevel({
      level: "A2",
      passage:
        "M&uuml;nchen **gro&szlig;en** n&auml;chstem k&ouml;nnen f&uuml;r K&ouml;ln sch&ouml;n",
    });

    const [first, second, third] = written.data.questions;

    if (!first || !second || !third) {
      throw new Error("Missing questions");
    }

    first.options = ["schön", "sch&ouml;n", "gut", "kalt"];
    second.question = "Read <b>this</b>.";
    third.options[0] = "K&#246;ln";
    vi.mocked(generateLevelTestBankPart).mockResolvedValue(written);

    const { confirmations, questions } = await writeLevelTestBankPart({
      level: "A2",
      pair: { language: "en", targetLanguage: "de" },
      part: "confirmations",
      wait: "soon",
    });

    const passage = "München großen nächstem können für Köln schön A2";

    expect(confirmations[0]?.passage).toBe(passage);
    expect(questions).toHaveLength(2);

    expect(questions[0]).toMatchObject({
      answerIndex: 0,
      options: ["Köln", "b", "c", "d"],
      passage,
    });
  });
});
