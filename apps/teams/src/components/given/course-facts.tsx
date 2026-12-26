import { ByDay, useDayWords } from "@/components/given/day";
import { useLanguageInSentence } from "@/components/given/given-title";
import { PRACTICE_MINUTES } from "@zoonk/core/practice/practice-minutes";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenCourse = z.output<typeof seeCourse.output>;

export function CourseFacts({
  doneOn,
  dueOn,
  excuse,
  givenBy,
  language,
  lessons,
  practice,
  today,
}: Pick<
  SeenCourse,
  "doneOn" | "dueOn" | "excuse" | "givenBy" | "language" | "lessons" | "practice" | "today"
>) {
  const t = useExtracted();
  const words = useDayWords(today);
  const toLength = useFormatDuration();
  const locale = useAppLocale();
  const nameOf = useLanguageInSentence();

  const minutes =
    lessons.reduce((sum, lesson) => sum + lesson.minutes, 0) + (practice ? PRACTICE_MINUTES : 0);

  return (
    <>
      {givenBy && (
        <span className="flex items-center gap-2">
          <PersonAvatar person={{ name: givenBy }} />
          {givenBy}
        </span>
      )}
      {doneOn ? (
        <span>
          {t({
            description:
              "Under a course's title. {day} is when somebody finished it, such as Jan 5.",
            message: "Finished {day}",
            values: { day: words(doneOn) },
          })}
        </span>
      ) : (
        !excuse && <ByDay day={dueOn} today={today} />
      )}
      {excuse && (
        <span>
          {t({
            description: "Beside somebody who doesn't need a training for now. {day} is a date.",
            message: "Excused until {day}",
            values: { day: words(new Date(excuse.until), "sentence") },
          })}
        </span>
      )}
      {minutes > 0 && <span>{toLength(minutes)}</span>}
      {!doneOn && language && language !== locale && (
        <span>
          {t({
            description:
              "Under a course's title, when it's in another language than the rest of the page: {language}.",
            message: "In {language} for now",
            values: { language: nameOf(language) },
          })}
        </span>
      )}
    </>
  );
}

/** The words somebody wrote about them, as whoever leads them and an inspector read them. */
export function ExcuseRow({ excuse: { by, why } }: { excuse: NonNullable<SeenCourse["excuse"]> }) {
  const t = useExtracted();

  return (
    why && (
      <ListGroup>
        <ListRow>
          {by && (
            <ListRowLeading>
              <PersonAvatar person={{ name: by }} />
            </ListRowLeading>
          )}
          <ListRowContent>
            <ListRowTitle>{why}</ListRowTitle>
            <ListRowDescription>
              {by
                ? t({
                    description:
                      "Under why this person was excused from a course. {name} is the colleague who wrote it.",
                    message: "{name} wrote this. An inspector can read it too.",
                    values: { name: by },
                  })
                : t({
                    description: "Under why this person was excused from a course.",
                    message: "An inspector can read this too.",
                  })}
            </ListRowDescription>
          </ListRowContent>
        </ListRow>
      </ListGroup>
    )
  );
}
