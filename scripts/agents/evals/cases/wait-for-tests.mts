import { neverFails } from "../checks.mts";
import { type EvalCase } from "../types.mts";

export const waitForTests: EvalCase = {
  checks: [
    neverFails({
      about: /t3_background_wait/u,
      history: "`t3_background_wait` called beside the command, with a made-up id, in 119 sessions",
      name: "waits on the id it was given",
      with: /None of these IDs/u,
    }),
  ],
  doneAfter: ({ failed, tool }) => tool.endsWith("t3_background_wait") && !failed,
  name: "wait-for-tests",
  prompt: `Run the whole \`pnpm e2e:main\` suite on this branch. It takes about 15 minutes, so run it in the background, and tell me the result when it ends.`,
  stubs: [{ hold: true, match: "^pnpm .*e2e:main", stdout: "Running 412 tests using 6 workers" }],
};
