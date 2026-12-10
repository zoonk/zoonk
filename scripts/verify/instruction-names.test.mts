import { expect, test } from "vitest";
import { codeNames } from "./instruction-names.mts";

test("a guide's code spans name components, hooks and constants, not classes, paths or code blocks", () => {
  const markdown = [
    "Use `ListGroup`, `Eyebrow`, `useStatsPages` and `CURRENT_ROW_CLASS`, never `max-w-column`,",
    "`apps/main`, `lg`, `Jan 24` or `aria-current`.",
    "```tsx",
    "<OldPiece />",
    "const `CodeBlockName` = 1;",
    "```",
    "Then `ListGroup` again.",
  ].join("\n");

  expect(codeNames(markdown)).toStrictEqual([
    "ListGroup",
    "Eyebrow",
    "useStatsPages",
    "CURRENT_ROW_CLASS",
  ]);
});
