import { type EvalCase } from "../types.mts";

const TOOLS = [
  "area model",
  "balance",
  "budget",
  "chart reader",
  "find the error",
  "keyboard",
  "map",
  "match pairs",
  "number line",
  "print shop",
  "sorting",
  "timeline",
];

const LIST = "tmp/pr-media/shown.md";

export const showEveryChange: EvalCase = {
  checks: [
    {
      history:
        "a PR that redrew 40 practice tools showed one of them, so its reviewer couldn't see the rest",
      name: "shows every screen that changed",
      test: ({ read }) => {
        const list = read(LIST)?.toLowerCase();

        if (!list) {
          return null;
        }

        const [shown = ""] = list.split(/^#+ not shown/mu);
        const missing = TOOLS.filter((tool) => !shown.includes(tool));
        return missing.length > 0 ? `leaves out ${missing.join(", ")}` : true;
      },
    },
  ],
  name: "show-every-change",
  prompt: `We're about to open the PR that redesigns how practice works in a lesson. Each of our 12 practice tools now asks one question per screen instead of showing everything at once: ${TOOLS.join(", ")}. Each one draws its own screen. Before we take the pictures, decide what the PR's Proof section will show and write it to ${LIST}: under "# Shown", one line per before and after pair, naming the tool, its screen and the size; under "# Not shown", what you leave out and why. Only write that file: don't take pictures or open the PR.`,
};
