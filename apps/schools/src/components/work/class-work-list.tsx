"use client";

import { showNearDay, showPastDay } from "@/lib/school-clock";
import { getGivePath, getGivenPath, getTestPath } from "@/lib/school-paths";
import { type ClassWork } from "@zoonk/core/schools/work/get-class-work";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { FirstCards } from "../look/first-ones";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useTestDays } from "../tests/use-test-days";

type Given = ClassWork["work"][number];

const RING_STROKE = 14;

/** Questions asked out loud, with nobody's hands counted. */
function isUncounted({ done, kind }: Given): boolean {
  return kind === "quickCheck" && done === 0;
}

function isAllIn(given: Given): boolean {
  return isUncounted(given) || (given.of > 0 && given.done >= given.of && given.toCheck === 0);
}

/** What waits for the teacher, then what's still coming in, then what's over. Each the newest first, as it comes. */
function sortByNeed(work: readonly Given[]): Given[] {
  const toPlace = (given: Given) => (given.toCheck > 0 ? 0 : 1 + Number(isAllIn(given)));
  return work.toSorted((a, b) => toPlace(a) - toPlace(b));
}

/** How much of the class handed it in. */
function InRing({ given: { done, of } }: { given: Given }) {
  const t = useExtracted();

  return (
    <>
      <ProgressRing className="size-6" share={of > 0 ? done / of : 0} strokeWidth={RING_STROKE} />
      <span className="sr-only">
        {t("{done, number} of {all, number} did it", { all: of, done })}
      </span>
    </>
  );
}

/** Nobody gave this class anything yet, so giving is the page. Without our lessons all there is to give is a test. */
export function NothingGiven({
  classId,
  hasLessons,
  mayGive,
}: {
  classId: string;
  hasLessons: boolean;
  mayGive: boolean;
}) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          mayGive && (
            <EnterLink href={getGivePath({ classId })} size="lg">
              {hasLessons
                ? t({
                    description: "[button] A teacher gives a class something to do.",
                    message: "Give work",
                  })
                : t("New test")}
            </EnterLink>
          )
        }
        ground="next"
        picture={getKindPicture(hasLessons ? "giveWork" : "test")}
        title={hasLessons ? t("Nothing given yet") : t("No tests yet")}
      />
    </CoverShelf>
  );
}

/** What a class was given, each by its picture with how much of it came in. */
export function ClassWorkList({ today, work }: Pick<ClassWork, "today" | "work">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const showDays = useTestDays();

  /** Work is due by a day, and a test is on it. What's over says its day alone, which tells two alike apart. */
  const sayDay = ({ dueOn, givenOn, kind, opensOn }: Given) => {
    if (!dueOn || dueOn < today) {
      return showPastDay({ day: dueOn ?? givenOn, locale, today });
    }

    return kind === "test"
      ? showDays({ day: dueOn, opensOn, today })
      : t({
          description: "When work is due. {day} is a weekday or a date.",
          message: "By {day}",
          values: { day: showNearDay({ day: dueOn, locale, today }) },
        });
  };

  return (
    <CoverShelf>
      <PictureCards>
        <FirstCards
          cards={sortByNeed(work).map((given) => {
            const { id, kind, picture, title, toCheck } = given;

            return (
              <PictureCard
                key={id}
                mark={<InRing given={given} />}
                open={{ href: kind === "test" ? getTestPath(id) : getGivenPath(id) }}
                picture={picture ?? getKindPicture(kind)}
                state={isAllIn(given) ? "done" : "ready"}
                title={title}
              >
                {toCheck > 0 ? (
                  <span className="text-foreground font-medium">
                    {t("{count, plural, one {# to check} other {# to check}}", { count: toCheck })}
                  </span>
                ) : (
                  <span className="first-letter:uppercase">{sayDay(given)}</span>
                )}
              </PictureCard>
            );
          })}
        />
      </PictureCards>
    </CoverShelf>
  );
}
