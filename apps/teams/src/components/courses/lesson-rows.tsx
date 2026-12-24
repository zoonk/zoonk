import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { useExtracted } from "next-intl";

export type LessonRow = {
  /** Null for one nobody can open yet. */
  href: string | null;
  minutes: number;
  title: string;
};

function Row({ lesson: { href, minutes, title }, place }: { lesson: LessonRow; place: number }) {
  const t = useExtracted();
  const long = t("{minutes} min", { minutes: String(minutes) });

  const inside = (
    <>
      <ListRowLeading className="text-muted-foreground font-mono text-xs">{place}</ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink
      end={
        <ListRowTrailing>
          {long}
          <RowChevron />
        </ListRowTrailing>
      }
      href={href}
    >
      {inside}
    </ListRowLink>
  ) : (
    <ListRow className="items-center">
      {inside}
      <ListRowTrailing>{long}</ListRowTrailing>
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
              <Row lesson={lesson} place={index + 1} />
            </li>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
