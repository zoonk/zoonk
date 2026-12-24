import { getItemPath, getShowLessonPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type NextForClass, type OwnLibraryLesson } from "@zoonk/core/schools/library/get-library";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { BookOpenIcon, FileTextIcon, FileUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ItemCode } from "./item-code";

function NextRow({ item, track }: NextForClass) {
  return (
    <li>
      <ListRowLink href={getItemPath({ itemId: item.id, subjectId: track.classSubjectId })}>
        <span className="text-muted-foreground w-12 shrink-0 self-center text-xs wrap-anywhere">
          {track.className}
        </span>
        <ListRowLeading>
          <SubjectGlyph subject={getSchoolSubject(track.subjectKey)} />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="line-clamp-2">
              <ItemLine text={item.title} />
            </ListRowTitle>
          </ListRowContent>
          {item.code && (
            <ListRowTrailing>
              <ItemCode>{item.code}</ItemCode>
            </ListRowTrailing>
          )}
        </ListRowBody>
      </ListRowLink>
    </li>
  );
}

/** A lesson only this school has. While it's being written there's nothing to open. */
function OwnLessonRow({ lesson: { id, isWritten, title, track } }: { lesson: OwnLibraryLesson }) {
  const t = useExtracted();

  const inside = (
    <>
      <ListRowIcon>
        <BookOpenIcon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
        </ListRowContent>
        {!isWritten && (
          <ListRowTrailing className="font-sans">
            {t({ description: "A lesson that isn't ready yet.", message: "Being written" })}
          </ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );

  return isWritten && track ? (
    <ListRowLink
      href={getShowLessonPath({
        classId: track.classId,
        lessonId: id,
        subjectId: track.classSubjectId,
      })}
    >
      {inside}
    </ListRowLink>
  ) : (
    <ListRow>{inside}</ListRow>
  );
}

/** Before anything is typed: what each class needs next, and what this teacher made. */
export function LibraryHome({
  canBringFile,
  next,
  own,
  teaches,
}: {
  canBringFile: boolean;
  next: readonly NextForClass[];
  own: readonly OwnLibraryLesson[];
  teaches: boolean;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-10">
      {next.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Next for your classes")}</PageSectionTitle>
          <ListGroup as="ul">
            {next.map((one) => (
              <NextRow key={`${one.track.classSubjectId}:${one.track.gradeKey}`} {...one} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {teaches && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "What this teacher planned or made.", message: "Made by you" })}
          </PageSectionTitle>
          <ListGroup>
            <ListRowLink href="/plans">
              <ListRowIcon>
                <FileTextIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{t("Lesson plans")}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
            {canBringFile && (
              <ListRowLink href="/library/from-file">
                <ListRowIcon>
                  <FileUpIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{t("A lesson from your own file")}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            )}
          </ListGroup>
        </PageSection>
      )}
      {own.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Only at your school")}</PageSectionTitle>
          <ListGroup as="ul">
            {own.map((lesson) => (
              <li key={lesson.id}>
                <OwnLessonRow lesson={lesson} />
              </li>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </div>
  );
}

const ROWS = ["w-44", "w-56", "w-36"];

export function LibraryRowsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-4 w-36 rounded-sm" />
      {ROWS.map((width) => (
        <Skeleton className={`${width} h-4 rounded-sm`} key={width} />
      ))}
    </div>
  );
}
