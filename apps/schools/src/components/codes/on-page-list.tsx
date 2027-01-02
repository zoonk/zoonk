import { type PublicCodePage } from "@zoonk/core/schools/library/public-codes";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  BookOpenIcon,
  ListChecksIcon,
  type LucideIcon,
  PrinterIcon,
  ScissorsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

function Piece({
  href,
  icon: Icon,
  name,
  size,
}: {
  /** Further down the page. Left out for what only a class opens. */
  href?: `#${string}`;
  icon: LucideIcon;
  name: string;
  size: string;
}) {
  const inside = (
    <>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{size}</ListRowTrailing>
      </ListRowBody>
    </>
  );

  return href ? (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={href}>
      {inside}
    </a>
  ) : (
    <ListRow>{inside}</ListRow>
  );
}

/** What there is for a topic, on the page everybody reads: its lessons, and what's further down. */
export function OnPageList({ lessons, plan }: Pick<PublicCodePage, "lessons" | "plan">) {
  const t = useExtracted();
  const { check, plan: schoolClass, worksheet } = plan.content;
  const activity = schoolClass.steps.find(({ kind }) => kind === "activity");

  return (
    <PageSection>
      <PageSectionTitle>{t("Ready to use")}</PageSectionTitle>
      <ListGroup>
        {lessons.map(({ id, minutes, title }) => (
          <Piece
            icon={BookOpenIcon}
            key={id}
            name={title}
            size={t("{minutes, number} min", { minutes })}
          />
        ))}
        {activity && (
          <Piece
            href="#activity"
            icon={ScissorsIcon}
            name={schoolClass.activity.title}
            size={t("{minutes, number} min", { minutes: activity.minutes })}
          />
        )}
        <Piece
          href="#sheet"
          icon={PrinterIcon}
          name={worksheet.title}
          size={t("{count, plural, one {# exercise} other {# exercises}}", {
            count: worksheet.exercises.length,
          })}
        />
        <Piece
          href="#check"
          icon={ListChecksIcon}
          name={t("Quick check")}
          size={t({
            description: "[practice-count] The questions of a quick check.",
            id: "quickCheckQuestions",
            message: "{count, plural, one {# question} other {# questions}}",
            values: { count: check.length },
          })}
        />
      </ListGroup>
    </PageSection>
  );
}
