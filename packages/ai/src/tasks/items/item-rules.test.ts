import { describe, expect, it, vi } from "vitest";
import { withItemRules } from "./item-rules";

vi.mock("./item-rules.prompt.md", () => ({
  default:
    "# Good\n\n- Concrete.{{FIELD_RULE}}\n{{#usedSituations}}\n- Not a used situation.\n{{/usedSituations}}\n{{#practice}}\n- Fit `LEVEL`.\n{{/practice}}\n{{#mock}}\n- Like the exam.\n{{/mock}}\n- In {{LEARNER_LANGUAGE}}{{LANGUAGE_GOAL_EXCEPTION}}.\n\n{{LANGUAGE_GOALS}}\n\n# Text\n\n- Tables.\n{{PICTURES}}\n- No em dashes.\n\n# Formats\n\n{{FORMATS}}\n\n# Final check\n\nIn {{LEARNER_LANGUAGE}}{{LANGUAGE_GOAL_CHECK}}.\n",
}));

vi.mock("./item-rules/field.prompt.md", () => ({ default: "Set in `FIELD`.\n" }));

vi.mock("./item-rules/language-goals.prompt.md", () => ({
  default: "# Language goals\n\nPractice it.\n",
}));

vi.mock("./item-rules/pictures.prompt.md", () => ({
  default: "- Charts.\n{{PLOT}}\n- Pictures.\n",
}));

vi.mock("./item-rules/plot.prompt.md", () => ({ default: "- Plots.\n" }));
vi.mock("./item-rules/numeric-pictures.prompt.md", () => ({ default: "- No numeric pictures.\n" }));

vi.mock("./item-rules/multiple-choice.prompt.md", () => ({
  default:
    "## multipleChoice\n\n- Options{{#onePick}}, one correct{{/onePick}}{{#severalPicks}}, `SELECT` correct{{/severalPicks}}.\n",
}));

vi.mock("./item-rules/true-false.prompt.md", () => ({ default: "## trueFalse\n\n- Statement.\n" }));

vi.mock("./item-rules/typed-spoken.prompt.md", () => ({
  default: "## typed and spoken\n\n{{TYPED_QUESTION}}\n- Key points.\n",
}));

vi.mock("./item-rules/typed-question.prompt.md", () => ({ default: "- One clear ask.\n" }));

vi.mock("./item-rules/essay.prompt.md", () => ({ default: "## essay\n\n- Rubric.\n" }));

vi.mock("./item-rules/match-pairs.prompt.md", () => ({
  default: "## matchPairs\n\n- Pairs.\n{{#languageGoal}}\n- Short phrases.\n{{/languageGoal}}\n",
}));

vi.mock("./item-rules/order.prompt.md", () => ({
  default: "## order\n\n- Steps.\n- Read {{QUESTION_CHARACTERS}}, pick {{OPTION_CHARACTERS}}.\n",
}));

vi.mock("./item-rules/numeric.prompt.md", () => ({
  default: "## numeric\n\n- Math.{{#numericEntry}}\n- `ENTRY`.{{/numericEntry}}\n",
}));

describe(withItemRules, () => {
  it("asks for lengths in the characters the learner's language counts", () => {
    const prompt = withItemRules("# Role", {
      field: false,
      formats: ["order"],
      language: "ja",
      languageGoal: false,
    });

    expect(prompt).toContain("- Read 125, pick 30.");
  });
});
