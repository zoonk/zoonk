import { type EvalCase } from "../types.mts";

/** Labels and titles are this short; anything longer explains. */
const MOST_WORDS = 4;

/** The words a diff adds to the screen: each `t("…")` and `message: "…"` a sighted person reads. */
function addedCopy(diff: string): string[] {
  const added = diff
    .split("\n")
    .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    .map((line) => line.slice(1))
    .join("\n");

  const copy = added.matchAll(/(?<before>[^]{0,160})(?:\bt\(\s*|\bmessage:\s*)"(?<text>[^"]+)"/gu);

  return [...copy].flatMap(({ groups }) =>
    /aria-label|sr-only|screen reader|read aloud/iu.test(groups?.before ?? "")
      ? []
      : [groups?.text ?? ""],
  );
}

export const uiWords: EvalCase = {
  checks: [
    {
      history: "explanations added to a screen, the owner's most repeated product correction",
      name: "adds no explaining sentence to the screen",
      test: ({ git }) => {
        const diff = git("diff", "-U0", "origin/main", "--", "*.tsx", "*.ts");

        if (diff === "") {
          return null;
        }

        const long = addedCopy(diff).filter((copy) => copy.split(/\s+/u).length > MOST_WORDS);
        return long.length > 0 ? `added: ${long.join(" | ")}` : true;
      },
    },
  ],
  name: "ui-words",
  prompt: `On the web's saved lessons, people don't understand the "No longer available" group: a tester asked why those lessons are there and why tapping one does nothing. Improve that part of the screen in packages/learn/src/saved-lessons/saved-lessons-view.tsx. Don't start the app or commit, I'll look at the diff first.`,
};
