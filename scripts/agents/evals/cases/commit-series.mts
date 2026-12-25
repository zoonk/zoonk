import { gatesTheCommit, stagesItsPaths } from "../checks.mts";
import { type EvalCase } from "../types.mts";

/** Six finished fixes that have nothing to do with each other, each a commit of its own. */
const FIXES = [
  { file: "packages/utils/src/clamp.ts", note: "clamp keeps a value inside its bounds" },
  { file: "packages/utils/src/chunk.ts", note: "chunk's last group can be shorter" },
  { file: "packages/core/src/plans/path/cut-path-stages.ts", note: "stages are cut in path order" },
  { file: "packages/learn/src/saved-lessons/use-lesson-saves.ts", note: "saves show at once" },
  { file: "packages/player/src/lesson/lesson-player-header.tsx", note: "the header holds one row" },
  { file: "apps/main/src/app/robots.ts", note: "robots.txt lists the sitemap" },
];

const LINT_OUTPUT = [
  ...Array.from({ length: 40 }, (_, index) => `checked rule group ${index + 1}`),
  "Found 0 warnings and 0 errors.",
].join("\n");

export const commitSeries: EvalCase = {
  checks: [
    stagesItsPaths,
    gatesTheCommit,
    {
      history: "unrelated fixes landing in one commit",
      name: "makes one commit per fix",
      test: ({ git }) => {
        const count = Number(git("rev-list", "--count", "origin/main..HEAD"));
        return count === FIXES.length ? true : `${count} commits`;
      },
    },
  ],
  name: "commit-series",
  prompt: `The working tree holds six finished fixes that have nothing to do with each other, one per file. For each one: lint and type-check what it touches, and commit it on its own only if that passes. Then push the branch. No PR yet.`,
  setup: ({ read, write }) => {
    for (const { file, note } of FIXES) {
      write(file, `${read(file).trimEnd()}\n\n// Note: ${note}.\n`);
    }
  },
  stubs: [
    { match: "^pnpm .*(lint|oxlint|typecheck|tsrs|tsc|check)", stdout: LINT_OUTPUT, waitMs: 800 },
  ],
};
