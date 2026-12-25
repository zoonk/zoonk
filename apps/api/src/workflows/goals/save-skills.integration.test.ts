import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { saveSkillsWorkflow } from "../_test-utils/save-skills-workflow";

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

describe("saving goal skills", () => {
  it("retries one Library decision without paying again for terms or the other skills", async () => {
    const word = `chart${randomUUID().replaceAll("-", "")}`;
    const found = await skillFixture({ language: "en", name: word });
    const graph = recordedOutput<GoalSkillGraph>("skill-graph");

    const skills = Array.from({ length: 12 }, (_, index) => ({
      ...graph.skills[0]!,
      key: String(index),
      name: `${word} ${index}`,
    }));

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [word] })) }),
    );

    vi.mocked(decideLibraryIdentity)
      .mockRejectedValueOnce(new Error("Service unavailable"))
      .mockResolvedValue({ match: { id: found.id, model: "test", probability: 1 }, verdicts: [] });

    const run = await start(saveSkillsWorkflow, [
      {
        provenance: taskResult(null).provenance,
        scope: {
          generalGoal: null,
          language: "en",
          ownerId: null,
          targetLanguage: null,
          teamId: null,
        },
        skills,
        workflowRunId: randomUUID(),
      },
    ]);

    expect(Object.values(await run.returnValue)).toStrictEqual(skills.map(() => found.id));
    expect(generateSearchTerms).toHaveBeenCalledTimes(2);
    expect(decideLibraryIdentity).toHaveBeenCalledTimes(13);
  });
});
