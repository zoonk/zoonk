import { useDayWords } from "@/components/given/day";
import { useLanguageInSentence } from "@/components/given/given-title";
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
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenCourse = z.output<typeof seeCourse.output>;

/** Only what isn't plain from its cover: it's done, not needed now, or in another language. */
export function CourseFacts({
  doneOn,
  excuse,
  language,
  today,
}: Pick<SeenCourse, "doneOn" | "excuse" | "language" | "today">) {
  const t = useExtracted();
  const words = useDayWords(today);
  const locale = useAppLocale();
  const nameOf = useLanguageInSentence();

  if (doneOn) {
    return t({
      description: "Under a course's title. {day} is when somebody finished it, such as Jan 5.",
      message: "Finished {day}",
      values: { day: words(doneOn) },
    });
  }

  if (excuse) {
    return t({
      description: "Beside somebody who doesn't need a training for now. {day} is a date.",
      message: "Excused until {day}",
      values: { day: words(new Date(excuse.until), "sentence") },
    });
  }

  return (
    language !== locale &&
    t({
      description:
        "Under a course's title, when it's in another language than the rest of the page: {language}.",
      message: "In {language} for now",
      values: { language: nameOf(language) },
    })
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
