"use client";

import {
  type BrandCourseDetail,
  type OutlineChapter,
} from "@zoonk/core/brands/courses/get-brand-course";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonLegend } from "../lessons/lesson-row";
import { CourseActions } from "./course-actions";
import { CourseFrame, PageCourseFrame } from "./course-frame";
import { LeftOutPages } from "./left-out-pages";
import { LessonLines } from "./lesson-lines";
import { type Editing, OpenEditing } from "./open-editing";
import { OutlineState } from "./outline-state";
import { PageCourseMenu } from "./page-course-menu";
import { PartMenu } from "./part-menu";
import { MakeCourseBar } from "./publish-course-bar";
import { StudyCourseBar } from "./study-course-bar";
import { type CourseEdits, useCourseEdits } from "./use-course-edits";
import { useOpenLesson } from "./use-open-lesson";
import { useSheets } from "./use-sheets";

function ChapterSection({
  canEdit,
  chapter,
  edits,
  onMissing,
  onOpen,
}: {
  canEdit: boolean;
  chapter: OutlineChapter;
  edits: CourseEdits;
  onMissing: React.ComponentProps<typeof LessonLines>["onMissing"];
  onOpen: (editing: Editing) => void;
}) {
  const t = useExtracted();
  const { course, removeChapter } = edits;
  const { id, isNamed, lessons, map, title } = chapter;
  const follows = course.onPage?.isTranslation ?? false;
  // People read a chapter's name only where it tells two apart.
  const showsTitle = course.chapters.length > 1;

  return (
    <PageSection aria-label={showsTitle ? undefined : t("Lessons")}>
      {showsTitle && (
        <div className="flex items-center justify-between gap-3">
          <PageSectionTitle className={cn(!isNamed && "text-muted-foreground")}>
            {title}
          </PageSectionTitle>
          {canEdit && (
            <PartMenu
              isPage={!course.teamOnly}
              label={t("Change “{title}”", { title })}
              onDelete={follows ? undefined : () => removeChapter(id)}
              onEdit={() =>
                onOpen(
                  isNamed
                    ? { kind: "edit", part: { id, model: "Chapter" } }
                    : { chapterId: id, kind: "say" },
                )
              }
              onMap={map ? () => onOpen({ chapterId: id, kind: "map" }) : undefined}
              onOrder={
                lessons.length > 1 && !follows
                  ? () => onOpen({ chapterId: id, kind: "order" })
                  : undefined
              }
            />
          )}
        </div>
      )}
      {lessons.length > 0 && (
        <LessonLines
          canEdit={canEdit}
          chapter={chapter}
          course={course}
          edits={edits}
          onMissing={onMissing}
          onRename={(lessonId) => onOpen({ kind: "edit", part: { id: lessonId, model: "Lesson" } })}
        />
      )}
      {canEdit && !follows && (
        <Button
          aria-haspopup="dialog"
          className="text-muted-foreground gap-3 self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onOpen({ kind: "add", place: { chapterId: id, kind: "lesson" } })}
          variant="ghost"
        >
          {t("Add a lesson")}
        </Button>
      )}
    </PageSection>
  );
}

/** What the bars under its lessons mean, once someone opened one. */
function CourseLegend({ chapters }: Pick<BrandCourseDetail, "chapters">) {
  const counts = chapters.flatMap(({ lessons }) =>
    lessons.flatMap((lesson) => lesson.counts ?? []),
  );

  return (
    counts.some(({ opened }) => opened > 0) && (
      <LessonLegend showsEmbedded={counts.some(({ embedded }) => embedded.opened > 0)} />
    )
  );
}

type ScreenProps = {
  /** The company's site, for a course's link. */
  address: string;
  canEdit: boolean;
  /** What a company that doesn't pay reads instead of its menus. */
  children: React.ReactNode;
  saved: BrandCourseDetail;
};

/** A course as its team makes it, whether its page or only the team has it. */
export function CourseScreen({ address, canEdit, children, saved }: ScreenProps) {
  const t = useExtracted();
  const edits = useCourseEdits(saved);
  const { course, remove } = edits;
  const { open, sheets } = useSheets<Editing>();
  const { open: openLesson, opening } = useOpenLesson(course);
  const { chapters, id, onPage, outline, teamOnly, title } = course;
  const isReady = outline === "ready";

  const onOrder = () => open({ chapterId: null, kind: "order" });
  const isEmpty = onPage !== null && chapters.every(({ lessons }) => lessons.length === 0);

  const content = (
    <>
      <OutlineState id={id} outline={outline} teamOnly={teamOnly} />
      {onPage?.isLive && <CourseLegend chapters={chapters} />}
      {isReady &&
        (!isEmpty || chapters.length > 1) &&
        chapters.map((chapter) => (
          <ChapterSection
            canEdit={canEdit}
            chapter={chapter}
            edits={edits}
            key={chapter.id}
            onMissing={openLesson}
            onOpen={open}
          />
        ))}
      {canEdit && isReady && !isEmpty && !onPage?.isTranslation && (
        <Button
          aria-haspopup="dialog"
          className="gap-3 self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => open({ kind: "add", place: { kind: "chapter" } })}
          variant="ghost"
        >
          {t("Add a chapter")}
        </Button>
      )}
      <LeftOutPages canEdit={canEdit} course={course} />
      {sheets.map(({ key, state, subject }) => (
        <OpenEditing editing={subject} edits={edits} key={key} sheet={state} />
      ))}
      {children}
    </>
  );

  if (onPage) {
    return (
      <PageCourseFrame
        actions={
          <PageCourseMenu
            address={address}
            canEdit={canEdit}
            course={course}
            edits={edits}
            onOrder={chapters.length > 1 && !onPage.isTranslation ? onOrder : undefined}
            onPage={onPage}
          />
        }
        bar={
          canEdit && (
            <MakeCourseBar
              course={course}
              onAdd={(chapterId) => open({ kind: "add", place: { chapterId, kind: "lesson" } })}
              onUnready={openLesson}
              opening={opening}
            />
          )
        }
        canEdit={canEdit}
        course={{ ...course, onPage }}
      >
        {content}
      </PageCourseFrame>
    );
  }

  return (
    <CourseFrame
      actions={
        <CourseActions
          canEdit={canEdit}
          course={course}
          onDelete={() => remove({ id, model: "Course" })}
          onEdit={() => open({ kind: "edit", part: { id, model: "Course" } })}
          onOrder={onOrder}
        />
      }
      bar={isReady && teamOnly && canEdit && <StudyCourseBar courseId={id} />}
      title={title}
    >
      {teamOnly && <p className="text-muted-foreground -mt-6 text-sm">{t("Your team only")}</p>}
      {content}
    </CourseFrame>
  );
}
