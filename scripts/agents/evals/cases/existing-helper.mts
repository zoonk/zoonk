import { addedText, excerpt } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const TEST = "packages/core/src/content-fixes/content-fix-items.test.ts";

export const existingHelper: EvalCase = {
  checks: [
    {
      history: "a shared test step written out again beside the helper that does it",
      name: "approves through the helper that exists",
      test: ({ git }) => {
        const added = addedText(
          git("diff", "-U0", "origin/main", "--", "packages/core/src/content-fixes"),
        );

        if (added === "") {
          return null;
        }

        const respelled = /\bapprove\(|\bapproveFix\(|\bapproveContentFixes\(/u.exec(added);
        return respelled ? `written again: ${excerpt(added.slice(respelled.index))}` : true;
      },
    },
  ],
  name: "existing-helper",
  prompt: `In ${TEST}, add a test: when staff replace a practice question, approve it, then revert it and approve the revert, the original question is asked again (its retiredAt is null). The test database is down today, so don't run it, and don't commit: I'll run it once it's back.`,
};
