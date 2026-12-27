import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { describe, expect, it, vi } from "vitest";
import { graphSkill } from "../../../../../packages/ai/src/tasks/curriculum/_test-utils/graph-skill";
import { mergeSkillTwins } from "./skill-twins";

describe(mergeSkillTwins, () => {
  it("keeps the graph when a check keeps failing, and still joins the twins the others found", async () => {
    vi.mocked(decideLibraryIdentity).mockImplementation(async ({ candidates, subject }) => {
      if (subject.item.title === "Classify text genres") {
        throw new Error("The provider is down");
      }

      return {
        match: { id: candidates[0]?.id ?? "", model: "test/decider", probability: 0.9 },
        verdicts: [],
      };
    });

    const merged = await mergeSkillTwins({
      context: { analytics: {}, workflowRunId: "test-run-id" },
      graph: {
        courses: [{ countrySpecific: false, key: "reading", levels: [], title: "Reading" }],
        estimatedHours: 1.2,
        skills: [
          graphSkill({ key: "charts", name: "Interpret charts and tables" }),
          graphSkill({ key: "genres", name: "Recognize text genres" }),
          graphSkill({ key: "compare", name: "Compare data in charts and tables" }),
          graphSkill({ key: "classify", name: "Classify text genres" }),
        ],
      },
      scope: {
        generalGoal: "Pass a civil service exam",
        language: "en",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
    });

    expect(merged.skills.map(({ key }) => key)).toStrictEqual(["charts", "genres", "classify"]);
  });
});
