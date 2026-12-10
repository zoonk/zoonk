import { describe, expect, it } from "vitest";
import { grammarTipText } from "../../../library/language/_utils/grammar-tip";
import { type GrammarTip } from "../../../library/steps/contract/grammar-tip-schema";
import { checkScreenContentChange } from "../screen-content-rules";
import { prepareScreenContent } from "./screen-content";

const step = { parts: [{ text: "How much is the rent?" }], text: "Ask the price." };
const tip = { language: "en", steps: [step] };
const PREVIOUS = { text: "Use `How much is` to ask the price of one thing.", title: "Prices" };

function prepare(content: object, language: string | null = "en") {
  return prepareScreenContent({
    before: PREVIOUS,
    content: content as never,
    kind: "explanation",
    language,
    tables: [],
  });
}

describe("fixing a grammar tip in place", () => {
  it("adds steps to an explanation without them and writes its text from them", () => {
    const { content, problem } = prepare({ text: "Anything", tip, title: "Prices" });

    expect(problem).toBeNull();
    expect(content).toStrictEqual({ text: grammarTipText(tip), tip, title: "Prices" });

    expect(
      checkScreenContentChange({ after: content, before: PREVIOUS, kind: "explanation" }),
    ).toMatchObject({ ok: true });
  });

  it("reshapes the steps and takes them off again", () => {
    const before = { text: grammarTipText(tip), tip, title: "Prices" };

    const reshaped: GrammarTip = {
      ...tip,
      steps: [
        { ...step, parts: [{ mark: true, text: "How much is" }, { text: " the rent?" }] },
        { mistake: "How much are dinner?", parts: [{ text: "How much is dinner?" }], text: "One." },
      ],
    };

    expect(
      checkScreenContentChange({
        after: { text: grammarTipText(reshaped), tip: reshaped, title: "Prices" },
        before,
        kind: "explanation",
      }),
    ).toMatchObject({ ok: true });

    expect(
      checkScreenContentChange({ after: PREVIOUS, before, kind: "explanation" }),
    ).toMatchObject({ ok: true });
  });

  it.each([
    ["at most 3 steps", { ...tip, steps: [step, step, step, step] }, "en", "at most 3 steps"],
    ["the lesson's language", { ...tip, language: "es" }, "en", 'lesson\'s language, "en"'],
    ["a language lesson", tip, null, "Only a language lesson"],
  ])("refuses a tip outside %s", (_rule, sent, language, problem) => {
    expect(prepare({ text: "x", tip: sent, title: "Prices" }, language).problem).toStrictEqual(
      expect.stringContaining(problem),
    );
  });

  it("writes a Serbian step's romanization from its corrected sentence", () => {
    const serbian = {
      language: "sr",
      steps: [
        {
          parts: [{ text: "Ово је " }, { mark: true, text: "тачно" }],
          romanization: "Ovo je pogrešno",
          text: "Use this form.",
        },
      ],
    };

    const { content, problem } = prepare({ text: "x", tip: serbian, title: "Forms" }, "sr");

    expect(problem).toBeNull();
    expect(content).toMatchObject({ tip: { steps: [{ romanization: "Ovo je tačno" }] } });
  });
});
