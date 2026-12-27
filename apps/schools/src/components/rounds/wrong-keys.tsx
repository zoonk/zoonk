"use client";

import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRoundNames } from "./use-round-names";

/** The tests with a question whose key a teacher says is wrong, until their office looks at it. */
export function WrongKeys({ page: { round, wrongKeys } }: { page: RoundPage }) {
  const t = useExtracted();
  const { sayGrade, saySubject } = useRoundNames(round);
  const tests = round.tests.filter(({ id }) => wrongKeys.some((one) => one.roundTestId === id));

  return (
    tests.length > 0 && (
      <ListGroup>
        {tests.map(({ gradeKey, id, subjectKey }) => (
          <ListRowLink href={getRoundTestPath({ roundId: round.id, roundTestId: id })} key={id}>
            <ListRowIcon>
              <KeyRoundIcon aria-hidden="true" className="text-warning" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "To whoever made a test: a teacher says the answer key of one of its questions is wrong.",
                  message: "Answer key to check",
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">
              {`${saySubject(subjectKey)}, ${sayGrade(gradeKey)}`}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    )
  );
}
