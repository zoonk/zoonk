import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { type SheetPage, layoutSheet } from "@zoonk/paper-scan/layout-sheet";

/** Whoever prints a sheet and whoever reads it lay it out here, from the same questions. */
export function getSheetPages({
  paper: { layouts, paper },
  variant,
}: {
  paper: Pick<TestPile, "layouts" | "paper">;
  variant: string;
}): SheetPage[] {
  return layoutSheet({
    paper,
    questions: (layouts[variant] ?? []).map(({ boxHeight, choices }, index) =>
      boxHeight === null ? { choices, number: index + 1 } : { boxHeight, number: index + 1 },
    ),
  });
}
