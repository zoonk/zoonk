import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowLink,
  ListRowNumber,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

export type LessonRow = {
  /** Null for one nobody can open yet. */
  href: string | null;
  minutes: number;
  title: string;
};

function Row({
  hasLinks,
  lesson: { href, minutes, title },
  place,
}: {
  /** Others in the list open. */
  hasLinks: boolean;
  lesson: LessonRow;
  place: number;
}) {
  const t = useExtracted();
  const long = t("{minutes} min", { minutes: String(minutes) });

  const inside = (
    <>
      <ListRowNumber>{place}</ListRowNumber>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink href={href}>
      {inside}
      <ListRowTrailing>{long}</ListRowTrailing>
    </ListRowLink>
  ) : (
    <ListRow className="items-center">
      {inside}
      <ListRowTrailing>{long}</ListRowTrailing>
      {hasLinks && <ListRowChevronSpace />}
    </ListRow>
  );
}

/** A course's lessons in order, to open and read as its people get them. */
export function LessonRows({ lessons }: { lessons: readonly LessonRow[] }) {
  const t = useExtracted();

  return (
    lessons.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Lessons")}</PageSectionTitle>
        <ListGroup as="ol">
          {lessons.map((lesson, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Two lessons can have one name, and the list never moves.
            <li key={index}>
              <Row
                hasLinks={lessons.some(({ href }) => href !== null)}
                lesson={lesson}
                place={index + 1}
              />
            </li>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
