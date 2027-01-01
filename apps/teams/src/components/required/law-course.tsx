import { TryAgainBeside } from "@/components/courses/try-again";
import { writeAgainAction } from "@/lib/actions/training-actions";
import { type OurCourse } from "@zoonk/core/teams/required/read-our-course";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  PictureCard,
  PictureCards,
  type PictureState,
} from "@zoonk/learn/_components/picture-card";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The lessons of our course on a law while it isn't all there: each turns as it's written, and nobody opens half of it. */
export function LawCourse({
  company,
  course: { course, hasFailed, isGoing, lessons },
  mayTryAgain,
  trainingId,
}: {
  company: string;
  course: OurCourse;
  mayTryAgain: boolean;
  trainingId: string;
}) {
  const t = useExtracted();

  const toState = (isWritten: boolean): PictureState => {
    if (isWritten) {
      return "ready";
    }

    return course === "writing" ? "making" : "waiting";
  };

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({ description: "Title of a page with the lessons of a course.", message: "Lessons" })}
        </PageSectionTitle>
        {hasFailed && mayTryAgain && (
          <TryAgainBeside ask={writeAgainAction.bind(null, company, { trainingId })} />
        )}
      </PageSectionHeader>
      <PictureCards>
        {lessons.map(({ hasFailed: isFailed, isWritten, picture, title }, place) => (
          <PictureCard
            // oxlint-disable-next-line react/no-array-index-key -- Nothing else names one before it opens, and the list never moves.
            key={place}
            mark={
              isFailed && (
                <CircleAlertIcon
                  aria-label={t("Couldn’t be written")}
                  className="text-warning size-4"
                />
              )
            }
            picture={picture}
            state={toState(isWritten)}
            title={title}
          />
        ))}
      </PictureCards>
      {isGoing && (
        <>
          <p className="sr-only" role="status">
            {t("Getting ready…")}
          </p>
          <RefreshUntilReady again={t("Check again")} />
        </>
      )}
    </PageSection>
  );
}
