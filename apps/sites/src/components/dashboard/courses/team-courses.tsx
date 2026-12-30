import { type TeamCourse } from "@zoonk/core/brands/courses/list-team-courses";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { WaitingDot } from "./waiting-dot";

/** The courses only the company's own people take, under what visitors see. */
export function TeamCourses({ courses }: { courses: readonly TeamCourse[] }) {
  const t = useExtracted();

  return (
    courses.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Your team only")}</PageSectionTitle>
        <ListGroup>
          {courses.map(({ hasWaiting, id, language, title }) => (
            <ListRowLink href={`/dashboard/courses/${id}`} key={id}>
              <ListRowIcon>
                <BookOpenIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle lang={language}>
                  {title}
                  {hasWaiting && <WaitingDot />}
                </ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
