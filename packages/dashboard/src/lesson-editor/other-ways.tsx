import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

/** Lessons that teach the same another way, each open to change like any other. */
export function OtherWays({
  courseId,
  lessons,
}: {
  courseId: string;
  lessons: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();

  return lessons.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{t("For people who need it another way")}</PageSectionTitle>
      <ListGroup>
        {lessons.map(({ id, title }) => (
          <ListRowLink href={`/dashboard/courses/${courseId}/${id}`} key={id}>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}
