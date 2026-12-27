import { OWN_TESTS_PATH, getItemPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type NextForClass, type OwnLibraryLesson } from "@zoonk/core/schools/library/get-library";
import {
  ListGroup,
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
import { ClipboardCheckIcon, FileTextIcon, FileUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ItemCode } from "./item-code";
import { OwnLessonList } from "./own-lesson-list";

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

/** Before anything is typed: what each class needs next, and what this teacher made. */
export function LibraryHome({
  canBringFile,
  givesTests,
  next,
  own,
  teaches,
}: {
  canBringFile: boolean;
  /** A substitute plans classes and gives none of them a test. */
  givesTests: boolean;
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
            {givesTests && (
              <ListRowLink href={OWN_TESTS_PATH}>
                <ListRowIcon>
                  <ClipboardCheckIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{t("Tests")}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            )}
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
          <PageSectionTitle>
            {t({
              description: "[heading] The lessons a teacher asked for by bringing a file.",
              message: "From your files",
            })}
          </PageSectionTitle>
          <OwnLessonList lessons={own} />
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
