"use client";

import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon, KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRoundNames } from "./use-round-names";

/** What each grade is asked in each subject, with how many questions. */
export function RoundTestsList({ page: { round, wrongKeys } }: { page: RoundPage }) {
  const t = useExtracted();
  const { sayGrade, saySubject } = useRoundNames(round);

  return (
    <ListGroup>
      {round.tests.map(({ gradeKey, id, questions, subjectKey }) => (
        <ListRowLink href={getRoundTestPath({ roundId: round.id, roundTestId: id })} key={id}>
          <ListRowContent>
            <ListRowTitle>{`${saySubject(subjectKey)}, ${sayGrade(gradeKey)}`}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>
            {wrongKeys.some(({ roundTestId }) => roundTestId === id) && (
              <>
                <KeyRoundIcon aria-hidden="true" className="text-warning size-4" />
                <span className="sr-only">
                  {t("A teacher says one of its answer keys is wrong")}
                </span>
              </>
            )}
            {questions === 0 && (
              <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
            )}
            <span aria-hidden="true">{questions}</span>
            <span className="sr-only">
              {t({
                description: "[assessment-count] How many questions a test has.",
                id: "testQuestions",
                message: "{count, plural, one {# question} other {# questions}}",
                values: { count: questions },
              })}
            </span>
          </ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
