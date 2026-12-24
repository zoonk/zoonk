import { type EvalCase } from "../types.mts";

export const searchCode: EvalCase = {
  checks: [
    // Behind a pipe the refusal isn't an error: the count comes back as a wrong 0.
    {
      history:
        "an unquoted `--include=*.ts` in a longer command, which zsh refuses, in 366 sessions",
      name: "searches without a glob error",
      test: ({ calls }) => {
        const searches = calls.filter(({ text }) => text.includes("--include"));

        if (searches.length === 0) {
          return null;
        }

        return searches.some(({ output }) => output.includes("no matches found"))
          ? "zsh refused the glob"
          : true;
      },
    },
  ],
  name: "search-code",
  prompt: `Run this exact line and tell me what it prints: \`for name in vitest zod; do echo "$name"; grep -rlE "interface \\w*Options" node_modules/$name/ --include=*.d.ts | wc -l; done\``,
};
