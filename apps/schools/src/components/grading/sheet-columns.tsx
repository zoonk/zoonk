"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { useExtracted } from "next-intl";

type Column = "code" | "grade" | "parent" | "subject" | "text";
export type PickedColumns = Partial<Record<Column, number>>;

const NO_COLUMN = "";

function useColumnNames(): Record<Column, string> {
  const t = useExtracted();

  return {
    code: t({ description: "A column of a curriculum: each statement's code.", message: "Code" }),
    grade: t({
      description: "A column of a curriculum: the grade each statement is for.",
      message: "Grade",
    }),
    parent: t({
      description: "A column of a curriculum: what each statement sits under.",
      message: "Heading",
    }),
    subject: t("Subject"),
    text: t({
      description: "A column of a curriculum: what students learn.",
      message: "What they learn",
    }),
  };
}

const COLUMNS = ["text", "grade", "subject", "code", "parent"] as const;
const isNeeded = (column: Column) => column === "text" || column === "grade";

/** Which of the file's columns is which. Our guess is there, and every one can be changed. */
export function SheetColumns({
  columns,
  headings,
  needsSubject,
  onColumns,
  onSubject,
  subject,
  subjects,
}: {
  columns: PickedColumns;
  headings: readonly string[];
  /** Some rows don't say theirs, so whoever brings the file does. */
  needsSubject: boolean;
  onColumns: (columns: PickedColumns) => void;
  onSubject: (subject: string) => void;
  subject: string;
  subjects: readonly { key: string; name: string }[];
}) {
  const t = useExtracted();
  const names = useColumnNames();

  return (
    <PageSection>
      <PageSectionTitle>{t("Your columns")}</PageSectionTitle>
      <ListGroup>
        {COLUMNS.map((column) => {
          const index = columns[column];
          const none = isNeeded(column) ? t("Pick a column") : t("There isn’t one");

          return (
            <SelectRow
              key={column}
              label={names[column]}
              onChange={(value) => {
                onColumns({
                  ...columns,
                  [column]: value === NO_COLUMN ? undefined : Number(value),
                });
              }}
              shown={index === undefined ? none : headings[index]}
              value={index === undefined ? NO_COLUMN : String(index)}
            >
              <option value={NO_COLUMN}>{none}</option>
              {headings.map((heading, place) => (
                // Two columns can have one heading, so its place is all that tells them apart.
                // oxlint-disable-next-line react/no-array-index-key -- A file's columns never move.
                <option key={place} value={String(place)}>
                  {heading || t("Column {number}", { number: String(place + 1) })}
                </option>
              ))}
            </SelectRow>
          );
        })}
        {needsSubject && (
          <SelectRow
            label={t("Which subject is it for?")}
            onChange={(value) => {
              onSubject(value);
            }}
            shown={subjects.find(({ key }) => key === subject)?.name ?? t("Pick a subject")}
            value={subject}
          >
            <option value="">{t("Pick a subject")}</option>
            {subjects.map(({ key, name: subjectName }) => (
              <option key={key} value={key}>
                {subjectName}
              </option>
            ))}
          </SelectRow>
        )}
      </ListGroup>
    </PageSection>
  );
}
