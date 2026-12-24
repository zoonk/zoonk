import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { type SheetPage, layoutSheet } from "@zoonk/paper-scan/layout-sheet";
import { getPaper } from "@zoonk/print/paper";

/** Room to write in, in millimeters. Sheets printed last month are read with these, so they never change. */
const NUMBER_BOX = 16;
const WORDS_BOX = 42;

/** Whoever prints a sheet and whoever reads it lay it out here, from the same questions. */
export function getSheetPages({
  paper: { layouts, place },
  variant,
}: {
  paper: Pick<TestOnPaper, "layouts" | "place">;
  variant: string;
}): SheetPage[] {
  return layoutSheet({
    paper: getPaper(place),
    questions: (layouts[variant] ?? []).map(({ choices, isNumber }, index) =>
      choices > 0
        ? { choices, number: index + 1 }
        : { boxHeight: isNumber ? NUMBER_BOX : WORDS_BOX, number: index + 1 },
    ),
  });
}
