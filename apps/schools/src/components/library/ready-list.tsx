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
  ClipboardListIcon,
  ListChecksIcon,
  type LucideIcon,
  PenLineIcon,
  PrinterIcon,
  ScissorsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useKindNames } from "../writing/use-kind-names";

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

/** What isn't there yet while the rest can be used. */
function OnTheWay({ icon: Icon, name }: { icon: LucideIcon; name: string }) {
  return (
    <ListRow className="text-muted-foreground">
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="font-normal">{name}</ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </ListRow>
  );
}

/**
 * Everything somebody can teach this with now. Each opens to look at before it's used: on a page of its own,
 * or further down the one everybody reads.
 */
export function ReadyList({
  board,
  isOnPage = false,
  item,
  lessons,
  moreLessons,
  moreWriting = false,
  plan,
  questions = 0,
  task = null,
  track,
}: Pick<LibraryPage, "board" | "item" | "lessons" | "moreLessons" | "track"> & {
  isOnPage?: boolean;
  /** Something to write is on its way. */
  moreWriting?: boolean;
  plan: Pick<PublicPlan, "content"> | null;
  /** How many the bank has, for whoever makes tests. */
  questions?: number;
  /** Something to write, for whoever may give it. */
  task?: LibraryPage["task"];
}) {
  const t = useExtracted();
  const kindNames = useKindNames();
  const at = { itemId: item.id, subjectId: track?.classSubjectId };

  const hrefOf = (piece: ItemPiece) =>
    isOnPage ? (`#${piece}` as const) : getPiecePath({ ...at, piece });

  const activity = plan?.content.plan.steps.find(({ kind }) => kind === "activity");

  if (!plan && !task && lessons.length === 0 && questions === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Ready to use")}</PageSectionTitle>
      <ListGroup>
        {lessons.map(({ id, minutes, title }) => (
          <Piece
            href={
              board &&
              getShowLessonPath({
                classId: board.classId,
                from: { itemId: item.id },
                lessonId: id,
                subjectId: board.classSubjectId,
              })
            }
            icon={BookOpenIcon}
            key={id}
            name={title}
            size={t("{minutes, number} min", { minutes })}
          />
        ))}
        {moreLessons && (
          <OnTheWay
            icon={BookOpenIcon}
            name={t({
              description: "Some lessons of a topic are still being written.",
              message: "More lessons on the way",
            })}
          />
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
            size={t({
              description: "[practice-count] The questions of a quick check.",
              message: "{count, plural, one {# question} other {# questions}}",
              values: { count: plan.content.check.length },
            })}
          />
        )}
        {questions > 0 && (
          <Piece
            href={getPiecePath({ ...at, piece: "questions" })}
            icon={ClipboardListIcon}
            name={t({
              description: "The questions about a topic a teacher can put in a test.",
              message: "Questions for a test",
            })}
            size={t({
              description: "[assessment-count] How many questions a test has.",
              id: "testQuestions",
              message: "{count, plural, one {# question} other {# questions}}",
              values: { count: questions },
            })}
          />
        )}
        {task && (
          <Piece
            href={getPiecePath({ ...at, piece: "writing" })}
            icon={PenLineIcon}
            name={task.content.title}
            size={
              task.content.kind
                ? kindNames[task.content.kind]
                : t({ description: "A text for students to write.", message: "Something to write" })
            }
          />
        )}
        {moreWriting && (
          <OnTheWay
            icon={PenLineIcon}
            name={t({
              description: "What students write about this topic is still being written by us.",
              message: "Writing task on the way",
            })}
          />
        )}
      </ListGroup>
    </PageSection>
  );
}
