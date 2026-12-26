"use client";

import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Doubt = SeenImport["doubts"]["rows"][number];
type OnAnswer = (id: string, answers: Partial<ListAnswers>) => void;

function useProblemLine() {
  const t = useExtracted();

  return ({ problem, value }: Doubt, where: string): string => {
    if (problem === "birthDate") {
      return t("{where}. Born {value}?", { value, where });
    }

    return problem === "letter" ? t("{where}. A letter is missing.", { where }) : where;
  };
}

function RowDoubt({ doubt, onAnswer }: { doubt: Doubt; onAnswer: OnAnswer }) {
  const t = useExtracted();
  const toProblem = useProblemLine();
  const { id, name, problem, row, sheet, value } = doubt;
  const isBirth = problem === "birthDate";
  const [fixed, setFixed] = useState(isBirth ? "" : value);

  const line = String(row);

  const where = sheet
    ? t({
        description: "Where a person is in the file: {sheet} is a spreadsheet tab's name.",
        message: "{sheet}, line {line}",
        values: { line, sheet },
      })
    : t("Line {line}", { line });

  const label = isBirth
    ? t("When {name} was born", { name })
    : t("The full name on line {line}", { line });

  return (
    <ListRow className="flex-col items-stretch gap-2 pb-3 sm:flex-row sm:items-center sm:pb-0">
      <ListRowContent className="py-2.5">
        <ListRowTitle>{name || where}</ListRowTitle>
        <ListRowDescription>{toProblem(doubt, where)}</ListRowDescription>
      </ListRowContent>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer(id, { rows: { [id]: isBirth ? { birthDate: fixed } : { name: fixed.trim() } } });
        }}
      >
        <Input
          aria-label={label}
          className="min-w-0 flex-1 sm:w-48"
          onChange={(event) => setFixed(event.target.value)}
          required
          type={isBirth ? "date" : "text"}
          value={fixed}
        />
        <Button disabled={!fixed.trim()} type="submit" variant="outline">
          {t("Save")}
        </Button>
        <Button
          onClick={() =>
            onAnswer(id, { rows: { [id]: isBirth ? { birthDate: null } : { skip: true } } })
          }
          variant="ghost"
        >
          {isBirth
            ? t({
                description: "Adds a person without the date we couldn't read.",
                message: "Skip",
              })
            : t({
                description: "[company-content] Leaves a line of a list out of what's brought in.",
                message: "Leave out",
              })}
        </Button>
      </form>
    </ListRow>
  );
}

/** Lines with something only a person can read, fixed where they are. */
export function RowDoubts({ doubts, onAnswer }: { doubts: Doubt[]; onAnswer: OnAnswer }) {
  const t = useExtracted();

  return (
    doubts.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("We couldn’t read these")}</PageSectionTitle>
        <ListGroup>
          {doubts.map((doubt) => (
            <RowDoubt doubt={doubt} key={doubt.id} onAnswer={onAnswer} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
