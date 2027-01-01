"use client";

import { SubjectPicture } from "@/components/look/picture";
import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { CircleAlertIcon, KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRoundNames } from "./use-round-names";

/** What each grade is asked in each subject, with how many questions. */
export function RoundTestsList({
  children,
  page: { round, wrongKeys },
}: {
  /** Where one more would go, while it's being made. */
  children?: React.ReactNode;
  page: RoundPage;
}) {
  const t = useExtracted();
  const { sayGrade, saySubject } = useRoundNames(round);

  return (
    <PictureCards>
      {round.tests.map(({ gradeKey, id, questions, subjectKey }) => (
        <PictureCard
          art={
            <SubjectPicture
              className="size-full"
              languages={round.languages}
              subjectKey={subjectKey}
            />
          }
          key={id}
          mark={
            wrongKeys.some(({ roundTestId }) => roundTestId === id) ? (
              <>
                <KeyRoundIcon aria-hidden="true" className="text-warning size-4" />
                <span className="sr-only">
                  {t("A teacher says one of its answer keys is wrong")}
                </span>
              </>
            ) : (
              questions === 0 && (
                <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
              )
            )
          }
          open={{ href: getRoundTestPath({ roundId: round.id, roundTestId: id }) }}
          title={`${saySubject(subjectKey)}, ${sayGrade(gradeKey)}`}
        >
          {t({
            description: "[assessment-count] How many questions a test has.",
            id: "testQuestions",
            message: "{count, plural, one {# question} other {# questions}}",
            values: { count: questions },
          })}
        </PictureCard>
      ))}
      {children}
    </PictureCards>
  );
}
