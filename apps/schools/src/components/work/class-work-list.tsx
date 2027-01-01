"use client";

import { getClassStudentsPath } from "@/lib/class-paths";
import { showPastDay } from "@/lib/school-clock";
import { getGivePath, getGivenPath, getTestPath } from "@/lib/school-paths";
import { type ClassWork } from "@zoonk/core/schools/work/get-class-work";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { FirstCards } from "../look/first-ones";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useTestDays } from "../tests/use-test-days";
import { useSayDue } from "./due-field";

type Given = ClassWork["work"][number];

/** Of what doesn't wait for its teacher. */
const MOST_OTHERS = 5;

/** Questions asked out loud, with nobody's hands counted. */
function isUncounted({ done, kind }: Given): boolean {
  return kind === "quickCheck" && done === 0;
}

function isAllIn(given: Given): boolean {
  return isUncounted(given) || (given.of > 0 && given.done >= given.of && given.toCheck === 0);
}

/** How many of the class did it, in the words its own page has. */
function HowMany({ given: { done, of } }: { given: Given }) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums @max-[32rem]/cover:text-sm">
      {t({
        description: "How many students did something, of everybody it's for.",
        message: "{count, number} of {of, number}",
        values: { count: done, of },
      })}
    </span>
  );
}

/** When it's for, or when it was. A day alone never says which. */
function useDayWords(today: string) {
  const t = useExtracted();
  const locale = useAppLocale();
  const sayDue = useSayDue();
  const showDays = useTestDays();

  return ({ dueOn, givenOn, kind, opensOn }: Given) => {
    if (!dueOn) {
      return t({
        description: "When work with no last day was given. {day} is a weekday or a date.",
        message: "Given {day}",
        values: { day: showPastDay({ day: givenOn, locale, today }) },
      });
    }

    if (kind !== "test") {
      return sayDue({ dueOn, today });
    }

    return dueOn < today
      ? t({
          description: "When a test was. {day} is a weekday or a date.",
          message: "Was on {day}",
          values: { day: showPastDay({ day: dueOn, locale, today }) },
        })
      : showDays({ day: dueOn, opensOn, today });
  };
}

/** Nobody gave this class anything yet, so giving is the page. Without our lessons all there is to give is a test. */
export function NothingGiven({
  classId,
  hasLessons,
  mayGive,
  subjectId,
}: {
  classId: string;
  hasLessons: boolean;
  mayGive: boolean;
  /** The one they're looking at. */
  subjectId: string | undefined;
}) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          mayGive && (
            <EnterLink href={getGivePath({ classId, subjectId })} size="lg">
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

/** What a class was given: all that waits for its teacher, then the newest of the rest. */
export function ClassWorkList({
  classId,
  paths,
  today,
  work,
}: Pick<ClassWork, "paths" | "today" | "work"> & { classId: string }) {
  const t = useExtracted();
  const sayDay = useDayWords(today);
  const waiting = work.filter(({ toCheck }) => toCheck > 0);
  const others = work.filter(({ toCheck }) => toCheck === 0);
  const onPaths = new Set(paths.flatMap(({ personIds }) => personIds)).size;

  return (
    <CoverShelf>
      <PictureCards>
        {onPaths > 0 && (
          <PictureCard
            open={{ href: getClassStudentsPath(classId) }}
            picture={getKindPicture("goal")}
            title={t({
              description:
                "[heading] The learning paths of a class's students: a few activities each.",
              message: "Paths",
            })}
          >
            {t("{count, plural, one {# student} other {# students}}", { count: onPaths })}
          </PictureCard>
        )}
        <FirstCards
          cards={[...waiting, ...others].map((given) => {
            const { id, kind, picture, title, toCheck } = given;

            return (
              <PictureCard
                key={id}
                mark={<HowMany given={given} />}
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
          most={waiting.length + MOST_OTHERS}
        />
      </PictureCards>
    </CoverShelf>
  );
}
