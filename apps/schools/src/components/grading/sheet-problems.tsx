"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

const SHOWN_PROBLEMS = 8;
/** The headings take the file's first row, so its second is row 2. */
const HEADING_ROWS = 1;

type Problem = { problem: "no-text" | "unknown-grade"; row: number; value: string };

/** The rows nobody could read, by their place in the file, to fix there and bring again. */
export function SheetProblems({ problems }: { problems: readonly Problem[] }) {
  const t = useExtracted();

  return (
    problems.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t("{count, plural, one {# row will be left out} other {# rows will be left out}}", {
            count: problems.length,
          })}
        </PageSectionTitle>
        <ListGroup>
          {problems.slice(0, SHOWN_PROBLEMS).map(({ problem, row, value }) => (
            <ListRow className="items-center" key={row}>
              <ListRowContent>
                <ListRowTitle>
                  {problem === "no-text"
                    ? t("It doesn’t say what they learn")
                    : t("“{value}” isn’t a grade level here", { value: value || "–" })}
                </ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                {t({
                  description: "Which line of a spreadsheet.",
                  message: "Row {number}",
                  values: { number: String(row + HEADING_ROWS) },
                })}
              </ListRowTrailing>
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
