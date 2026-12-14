import { sandboxCodeRunnerFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { toJson } from "../../staff/content-fixes/_utils/resolved-change";
import { screenContentProblem } from "../../staff/content-fixes/handlers/screen-content";
import { unmetCodeLanguages } from "../lessons/_utils/code-language-demand";
import { parseStepContent } from "../steps/contract/step-contract";
import { checkActivityAnswer } from "./activity-answers";
import { describeCodeLanguage } from "./programs/program-languages";
import { sandboxLanguageSchema } from "./programs/sandbox-contract";
import { validateActivity, validateExploreActivity } from "./validate-activity";
import { describeActivityTemplates } from "./writer-templates";

vi.mock("./retired-runners", () => ({ RETIRED_RUNNERS: new Set(["bash"]) }));

const runner = sandboxCodeRunnerFixtures.find((item) => item.fields.language === "bash");

if (!runner) {
  throw new Error("Missing Bash runner fixture");
}

const explore = { fields: runner.fields, template: runner.template };

describe("retired runners", () => {
  it("keeps a retired runner playable and gradable but excludes it from new exercises", () => {
    const stored = parseStepContent("activity", runner);

    expect(parseStepContent("explanation", { explore, text: "Try this." }).explore).toStrictEqual(
      explore,
    );

    expect(describeCodeLanguage("bash")?.runsOnDevice).toBe(false);
    expect(sandboxLanguageSchema.parse("bash")).toBe("bash");
    expect(checkActivityAnswer(stored, { kind: "output", output: "12" })).toBe(true);
    expect(validateActivity(runner).ok).toBe(false);
    expect(validateExploreActivity(explore).ok).toBe(false);

    const [writer] = describeActivityTemplates(["codeRunner"]);

    expect(writer?.schema).toContain('"go"');
    expect(writer?.schema).not.toContain('"bash"');
    expect(writer?.description).not.toContain("Bash");
  });

  it("allows staff to repair a retired runner in place without introducing another or skipping validation", () => {
    const content = toJson({ ...runner, prompt: "Calculate the total." });
    const edit = { content, kind: "activity" as const, tables: [] };

    expect(screenContentProblem({ ...edit, before: toJson(runner) })).toBeNull();

    expect(
      screenContentProblem({
        ...edit,
        before: toJson({ ...runner, fields: { ...runner.fields, language: "go" } }),
      }),
    ).not.toBeNull();

    const invalid = {
      ...runner,
      fields: { ...runner.fields, solution: runner.fields.starterCode },
    };

    expect(
      screenContentProblem({ ...edit, before: content, content: toJson(invalid) }),
    ).not.toBeNull();

    const explanation = {
      content: toJson({ explore, text: "Try this." }),
      kind: "explanation" as const,
      tables: [],
    };

    expect(screenContentProblem(explanation)).not.toBeNull();
    expect(screenContentProblem({ ...explanation, before: explanation.content })).toBeNull();
  });

  it("counts reading exercises using retired aliases without counting runnable code or explanations", () => {
    const shell = "~~~sh\nexample\n~~~";

    expect(
      unmetCodeLanguages([
        { content: { fields: { problem: shell }, template: "findError" }, kind: "activity" },
        {
          content: {
            fields: { steps: [{ text: "~~~sol\nexample\n~~~" }] },
            template: "processOrder",
          },
          kind: "activity",
        },
        {
          content: { context: "~~~elm\nunfinished", question: "~~~go\nexample\n~~~" },
          kind: "check",
        },
        { content: { text: "~~~zig\nexample\n~~~" }, kind: "explanation" },
      ]),
    ).toStrictEqual(["Bash", "Solidity"]);
  });
});
