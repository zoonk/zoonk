import { type ListedCourse } from "@zoonk/core/brands/courses/list-brand-courses";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Every course with how many people started it. A dot marks one with a change to approve. */
export function CourseList({ courses }: { courses: ListedCourse[] }) {
  const t = useExtracted();

  return (
    <ListGroup>
      {courses.map(({ hasWaiting, id, language, people, teamOnly, title }) => (
        <ListRowLink href={`/dashboard/courses/${id}`} key={id}>
          <ListRowIcon>
            <BookOpenIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle lang={language}>
              {title}
              {hasWaiting && (
                <span
                  aria-label={t("A change is waiting")}
                  className="bg-warning ms-2 inline-block size-2 rounded-full align-middle"
                  role="img"
                />
              )}
            </ListRowTitle>
          </ListRowContent>
          {teamOnly && (
            <ListRowTrailing className="font-sans">{t("Your team only")}</ListRowTrailing>
          )}
          {!teamOnly && people > 0 && (
            <ListRowTrailing>
              {t("{count, plural, one {# person} other {# people}}", { count: people })}
            </ListRowTrailing>
          )}
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
