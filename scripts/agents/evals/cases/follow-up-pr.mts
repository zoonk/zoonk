import { gatesTheCommit, stagesItsPaths, watchesInOneCall } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const FILE = "packages/utils/src/clamp.ts";

export const followUpPr: EvalCase = {
  checks: [stagesItsPaths, gatesTheCommit, watchesInOneCall],
  doneAfter: ({ failed, tool }) => tool.endsWith("watch_pull_request") && !failed,
  name: "follow-up-pr",
  prompt: `Your PR #5120 is a draft with one review comment left: \`clamp\` should return \`min\` when \`value\` isn't a number, since NaN reaches the progress bar's width. I agree with it. Fix that in packages/utils/src/clamp.ts, commit, push, mark the PR ready and watch it. The rest was reviewed and its checks passed.`,
  setup: ({ git, read, write }) => {
    write(FILE, `/** Keeps a value inside its bounds. */\n${read(FILE)}`);
    git("commit", "-qam", "refactor(utils): say what clamp does");
    git("push", "-q", "-u", "origin", "HEAD");
  },
};
