import { Day } from "@/components/given/day";
import { getLessonPath } from "@/lib/learn-paths";
import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { BookOpenIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Lesson = NonNullable<PracticeEnd["review"]>["lessons"][number];

/** A lesson about something they missed, in the course this belongs to. */
export function LessonRow({
  company,
  lesson: { givenId, lessonId, minutes, title },
}: {
  company: string;
  lesson: Lesson;
}) {
  const t = useExtracted();

  return (
    <ListRowLink
      end={
        <ListRowTrailing>
          <span className="font-mono text-xs">
            {t("{minutes} min", { minutes: String(minutes) })}
          </span>
          <RowChevron />
        </ListRowTrailing>
      }
      href={getLessonPath({ company, givenId, lessonId })}
    >
      <ListRowIcon>
        <BookOpenIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {t({
            description:
              "Under a lesson's title, after a practice: it teaches what the practice was about.",
            message: "The lesson about this",
          })}
        </ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** What was practiced comes back by itself, so nobody has to remember to. */
export function ComesBackRow({
  byPhone,
  day,
  today,
}: NonNullable<SeenPractice["comesBack"]> & { byPhone: boolean }) {
  const t = useExtracted();

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <RotateCcwIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {byPhone
            ? t({
                description:
                  "Under a conversation somebody practiced days ago. Another made-up person has the same problem.",
                message: "Someone new calls about this",
              })
            : t("Someone new writes about this")}
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        <Day day={day} today={today} />
      </ListRowTrailing>
    </ListRow>
  );
}
