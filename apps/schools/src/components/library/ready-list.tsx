import { getPiecePath, getShowLessonPath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import {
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

/** Everything somebody can teach this with now. Each opens to look at before it's used. */
export function ReadyList({
  item,
  lessons,
  moreLessons,
  moreWriting,
  plan,
  task,
  track,
}: Pick<
  LibraryPage,
  "item" | "lessons" | "moreLessons" | "moreWriting" | "plan" | "task" | "track"
>) {
  const t = useExtracted();
  const kindNames = useKindNames();
  const at = { itemId: item.id, subjectId: track?.classSubjectId };
  const activity = plan?.content.plan.steps.find(({ kind }) => kind === "activity");

  if (!plan && !task && lessons.length === 0) {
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
            href={getPiecePath({ ...at, piece: "activity" })}
            icon={ScissorsIcon}
            name={plan.content.plan.activity.title}
            size={t("{minutes, number} min", { minutes: activity.minutes })}
          />
        )}
        {plan && (
          <Piece
            href={getPiecePath({ ...at, piece: "sheet" })}
            icon={PrinterIcon}
            name={plan.content.worksheet.title}
            size={t("{count, plural, one {# exercise} other {# exercises}}", {
              count: plan.content.worksheet.exercises.length,
            })}
          />
        )}
        {plan && (
          <Piece
            href={getPiecePath({ ...at, piece: "check" })}
            icon={ListChecksIcon}
            name={t("Quick check")}
            size={t("{count, plural, one {# question} other {# questions}}", {
              count: plan.content.check.length,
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
                : t({ description: "A text for students to write.", message: "Writing" })
            }
          />
        )}
        {moreWriting && (
          <OnTheWay
            icon={PenLineIcon}
            name={t({
              description: "What students write about this topic is still being written by us.",
              message: "Something to write on the way",
            })}
          />
        )}
      </ListGroup>
    </PageSection>
  );
}
