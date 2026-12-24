import { type ItemPiece, getPiecePath, getShowLessonPath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { type PublicPlan } from "@zoonk/core/schools/library/public-codes";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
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
  /** Null when there's nobody's board to open it on. */
  href: string | null;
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

  if (href?.startsWith("#")) {
    return (
      <a className={LIST_ROW_INTERACTIVE_CLASS} href={href}>
        {inside}
      </a>
    );
  }

  return href ? <ListRowLink href={href}>{inside}</ListRowLink> : <ListRow>{inside}</ListRow>;
}

/**
 * Everything somebody can teach this with now. Each opens to look at before it's used: on a page of its own,
 * or further down the one everybody reads.
 */
export function ReadyList({
  isOnPage = false,
  item,
  lessons,
  moreLessons,
  plan,
  track,
}: Pick<LibraryPage, "item" | "lessons" | "moreLessons" | "track"> & {
  isOnPage?: boolean;
  plan: Pick<PublicPlan, "content"> | null;
}) {
  const t = useExtracted();
  const at = { itemId: item.id, subjectId: track?.classSubjectId };

  const hrefOf = (piece: ItemPiece) =>
    isOnPage ? (`#${piece}` as const) : getPiecePath({ ...at, piece });

  const activity = plan?.content.plan.steps.find(({ kind }) => kind === "activity");

  if (!plan && lessons.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Ready to use")}</PageSectionTitle>
      <ListGroup>
        {lessons.map(({ id, minutes, title }) => (
          <Piece
            href={
              track &&
              getShowLessonPath({
                classId: track.classId,
                lessonId: id,
                subjectId: track.classSubjectId,
              })
            }
            icon={BookOpenIcon}
            key={id}
            name={title}
            size={t("{minutes, number} min", { minutes })}
          />
        ))}
        {moreLessons && (
          <ListRow className="text-muted-foreground">
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle className="font-normal">
                  {t({
                    description: "Some lessons of a topic are still being written.",
                    message: "More lessons on the way",
                  })}
                </ListRowTitle>
              </ListRowContent>
            </ListRowBody>
          </ListRow>
        )}
        {plan && activity && (
          <Piece
            href={hrefOf("activity")}
            icon={ScissorsIcon}
            name={plan.content.plan.activity.title}
            size={t("{minutes, number} min", { minutes: activity.minutes })}
          />
        )}
        {plan && (
          <Piece
            href={hrefOf("sheet")}
            icon={PrinterIcon}
            name={plan.content.worksheet.title}
            size={t("{count, plural, one {# exercise} other {# exercises}}", {
              count: plan.content.worksheet.exercises.length,
            })}
          />
        )}
        {plan && (
          <Piece
            href={hrefOf("check")}
            icon={ListChecksIcon}
            name={t("Quick check")}
            size={t("{count, plural, one {# question} other {# questions}}", {
              count: plan.content.check.length,
            })}
          />
        )}
      </ListGroup>
    </PageSection>
  );
}
