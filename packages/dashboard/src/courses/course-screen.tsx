"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import {
  ListGroup,
  ListRowContent,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DashboardChildPage } from "../page/child-page";
import { AddPart, type PartPlace } from "./add-part";
import { ChapterMapDrawer } from "./chapter-map";
import { type CoursePart, EditPart } from "./edit-part";
import { ExportLessons } from "./export-lessons";
import { OrderDrawer } from "./order-drawer";
import { OutlineState } from "./outline-state";
import { PartMenu } from "./part-menu";
import { StudyCourseBar } from "./study-course-bar";
import { useCourseEdits } from "./use-course-edits";
import { WaitingDot } from "./waiting-dot";

type Chapter = BrandCourseDetail["chapters"][number];

/** What's open over the course. */
type Editing =
  | { chapterId: string; kind: "map" }
  | { chapterId: string | null; kind: "order" }
  | { kind: "add"; place: PartPlace }
  | { kind: "edit"; part: Pick<CoursePart, "id" | "model"> };

function findPart(course: BrandCourseDetail, { id, model }: Pick<CoursePart, "id" | "model">) {
  const rows = {
    Chapter: course.chapters,
    Course: [course],
    Lesson: course.chapters.flatMap((chapter) => chapter.lessons),
  }[model];

  const row = rows.find((part) => part.id === id);
  return row && { description: row.description, id, model, title: row.title };
}

function LessonRows({
  canEdit,
  chapter,
  courseId,
  onDelete,
  onEdit,
}: {
  canEdit: boolean;
  chapter: Chapter;
  courseId: string;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {chapter.lessons.map(({ hasWaiting, id, isWritten, title }) => (
        <ListRowLinkWithAction
          action={
            canEdit && (
              <PartMenu
                label={t("Change “{title}”", { title })}
                onDelete={() => onDelete(id)}
                onEdit={() => onEdit(id)}
              />
            )
          }
          href={`/dashboard/courses/${courseId}/${id}`}
          key={id}
        >
          <ListRowContent>
            <ListRowTitle>
              {title}
              {hasWaiting && <WaitingDot />}
            </ListRowTitle>
          </ListRowContent>
          {!isWritten && (
            <ListRowTrailing className="font-sans">{t("Not written yet")}</ListRowTrailing>
          )}
        </ListRowLinkWithAction>
      ))}
    </ListGroup>
  );
}

function ChapterSection({
  canEdit,
  chapter,
  courseId,
  edits: { removeChapter, removeLesson },
  onOpen,
}: {
  canEdit: boolean;
  chapter: Chapter;
  courseId: string;
  edits: Pick<ReturnType<typeof useCourseEdits>, "removeChapter" | "removeLesson">;
  onOpen: (editing: Editing) => void;
}) {
  const t = useExtracted();
  const { id, lessons, map, title } = chapter;

  return (
    <PageSection>
      <div className="flex items-center justify-between gap-3">
        <PageSectionTitle>{title}</PageSectionTitle>
        {canEdit && (
          <PartMenu
            label={t("Change “{title}”", { title })}
            onDelete={() => removeChapter(id)}
            onEdit={() => onOpen({ kind: "edit", part: { id, model: "Chapter" } })}
            onMap={map ? () => onOpen({ chapterId: id, kind: "map" }) : undefined}
            onOrder={
              lessons.length > 1 ? () => onOpen({ chapterId: id, kind: "order" }) : undefined
            }
          />
        )}
      </div>
      <LessonRows
        canEdit={canEdit}
        chapter={chapter}
        courseId={courseId}
        onDelete={(lessonId) => removeLesson({ chapterId: id, id: lessonId })}
        onEdit={(lessonId) => onOpen({ kind: "edit", part: { id: lessonId, model: "Lesson" } })}
      />
      {canEdit && (
        <Button
          className="text-muted-foreground self-start"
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

function CourseActions({
  canEdit,
  course: { chapters, id, title },
  onDelete,
  onOpen,
}: {
  canEdit: boolean;
  course: BrandCourseDetail;
  onDelete: () => void;
  onOpen: (editing: Editing) => void;
}) {
  const t = useExtracted();

  return (
    <>
      {chapters.some((chapter) => chapter.lessons.some((lesson) => lesson.isWritten)) && (
        <ExportLessons courseId={id} />
      )}
      {canEdit && (
        <PartMenu
          label={t("Change “{title}”", { title })}
          onDelete={onDelete}
          onEdit={() => onOpen({ kind: "edit", part: { id, model: "Course" } })}
          onOrder={
            chapters.length > 1 ? () => onOpen({ chapterId: null, kind: "order" }) : undefined
          }
        />
      )}
    </>
  );
}

/** What someone opened over the course: its own sheet, until they're done or close it. */
function OpenEditing({
  editing,
  edits: { course, orderChapters, orderLessons },
  onClose,
}: {
  editing: Editing;
  edits: Pick<ReturnType<typeof useCourseEdits>, "course" | "orderChapters" | "orderLessons">;
  onClose: () => void;
}) {
  const t = useExtracted();
  const { chapters, id } = course;

  if (editing.kind === "add") {
    return <AddPart courseId={id} onClose={onClose} place={editing.place} />;
  }

  if (editing.kind === "edit") {
    const part = findPart(course, editing.part);
    return part && <EditPart onClose={onClose} part={part} />;
  }

  const chapter = chapters.find((row) => row.id === editing.chapterId);

  if (editing.kind === "map") {
    return chapter?.map && <ChapterMapDrawer map={chapter.map} onClose={onClose} />;
  }

  return (
    <OrderDrawer
      items={(chapter?.lessons ?? chapters).map((item) => ({ id: item.id, label: item.title }))}
      onClose={onClose}
      onSave={chapter ? (ids) => orderLessons(chapter.id, ids) : orderChapters}
      title={chapter ? t("Order of the lessons") : t("Order of the chapters")}
    />
  );
}

/** A course as its team keeps it: chapters, their lessons, and what can be done with each. */
export function CourseScreen({
  canEdit,
  children,
  saved,
}: {
  canEdit: boolean;
  /** What a company that doesn't pay reads instead of its menus. */
  children: React.ReactNode;
  saved: BrandCourseDetail;
}) {
  const t = useExtracted();
  const edits = useCourseEdits(saved);
  const { course, remove } = edits;
  const [editing, setEditing] = useState<Editing | null>(null);
  const { chapters, id, title } = course;

  return (
    <DashboardChildPage
      actions={
        <CourseActions
          canEdit={canEdit}
          course={course}
          onDelete={() => remove({ id, model: "Course" })}
          onOpen={setEditing}
        />
      }
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      title={title}
    >
      {course.teamOnly && (
        <p className="text-muted-foreground -mt-6 text-sm">{t("Your team only")}</p>
      )}
      <OutlineState
        id={id}
        outline={course.outline}
        problemId={course.problemId}
        teamOnly={course.teamOnly}
      />
      {course.outline === "ready" &&
        chapters.map((chapter) => (
          <ChapterSection
            canEdit={canEdit}
            chapter={chapter}
            courseId={id}
            edits={edits}
            key={chapter.id}
            onOpen={setEditing}
          />
        ))}
      {canEdit && course.outline === "ready" && (
        <Button
          className="self-start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setEditing({ kind: "add", place: { kind: "chapter" } })}
          size="lg"
          variant="outline"
        >
          {t("Add a chapter")}
        </Button>
      )}
      {editing && <OpenEditing editing={editing} edits={edits} onClose={() => setEditing(null)} />}
      {children}
      {canEdit && course.teamOnly && course.outline === "ready" && <StudyCourseBar courseId={id} />}
    </DashboardChildPage>
  );
}
