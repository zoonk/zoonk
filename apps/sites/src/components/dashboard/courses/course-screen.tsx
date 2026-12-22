"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DashboardChildPage } from "../dashboard-page";
import { ExportLessons } from "./export-lessons";
import { OrderDrawer } from "./order-drawer";
import { OutlineState } from "./outline-state";
import { PartMenu } from "./part-menu";
import { StudyCourseBar } from "./study-course-bar";
import { type CoursePart, useCourseEdits } from "./use-course-edits";
import { WaitingDot } from "./waiting-dot";

const MAX_TITLE = 120;

type Chapter = BrandCourseDetail["chapters"][number];

type Editing = (CoursePart & { kind: "rename" }) | { chapterId: string | null; kind: "order" };

function LessonRows({
  canEdit,
  chapter,
  courseId,
  onArchive,
  onRename,
}: {
  canEdit: boolean;
  chapter: Chapter;
  courseId: string;
  onArchive: (id: string) => void;
  onRename: (lesson: { id: string; title: string }) => void;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {chapter.lessons.map((lesson) => {
        const menu = canEdit && (
          <PartMenu
            label={t("Change “{title}”", { title: lesson.title })}
            onArchive={() => onArchive(lesson.id)}
            onRename={() => onRename(lesson)}
          />
        );

        const title = (
          <ListRowContent>
            <ListRowTitle>
              {lesson.title}
              {lesson.hasWaiting && <WaitingDot />}
            </ListRowTitle>
          </ListRowContent>
        );

        return lesson.isWritten ? (
          <ListRowLinkWithAction
            action={menu}
            href={`/dashboard/courses/${courseId}/${lesson.id}`}
            key={lesson.id}
          >
            {title}
          </ListRowLinkWithAction>
        ) : (
          <div className="flex items-center gap-1" data-slot="list-row-with-action" key={lesson.id}>
            <ListRow className="min-w-0 flex-1">
              {title}
              <ListRowTrailing className="font-sans">{t("Not written yet")}</ListRowTrailing>
            </ListRow>
            {menu}
          </div>
        );
      })}
    </ListGroup>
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
  const { archive, course, orderChapters, orderLessons, rename } = useCourseEdits(saved);
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  const { chapters, id, title } = course;

  const ordered =
    editing?.kind === "order" &&
    (editing.chapterId === null
      ? { items: chapters, save: orderChapters, title: t("Order of the chapters") }
      : {
          items: chapters.find((chapter) => chapter.id === editing.chapterId)?.lessons ?? [],
          save: (ids: string[]) => orderLessons(editing.chapterId ?? "", ids),
          title: t("Order of the lessons"),
        });

  return (
    <DashboardChildPage
      actions={
        <>
          {chapters.some((chapter) => chapter.lessons.some((lesson) => lesson.isWritten)) && (
            <ExportLessons courseId={id} />
          )}
          {canEdit && (
            <PartMenu
              label={t("Change “{title}”", { title })}
              onArchive={() => archive({ id, model: "Course" })}
              onOrder={
                chapters.length > 1
                  ? () => setEditing({ chapterId: null, kind: "order" })
                  : undefined
              }
              onRename={() => setEditing({ id, kind: "rename", model: "Course", title })}
            />
          )}
        </>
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
          <PageSection key={chapter.id}>
            <div className="flex items-center justify-between gap-3">
              <PageSectionTitle>{chapter.title}</PageSectionTitle>
              {canEdit && (
                <PartMenu
                  label={t("Change “{title}”", { title: chapter.title })}
                  onArchive={() => archive({ id: chapter.id, model: "Chapter" })}
                  onOrder={
                    chapter.lessons.length > 1
                      ? () => setEditing({ chapterId: chapter.id, kind: "order" })
                      : undefined
                  }
                  onRename={() =>
                    setEditing({
                      id: chapter.id,
                      kind: "rename",
                      model: "Chapter",
                      title: chapter.title,
                    })
                  }
                />
              )}
            </div>
            <LessonRows
              canEdit={canEdit}
              chapter={chapter}
              courseId={id}
              onArchive={(lessonId) => archive({ id: lessonId, model: "Lesson" })}
              onRename={(lesson) =>
                setEditing({ id: lesson.id, kind: "rename", model: "Lesson", title: lesson.title })
              }
            />
          </PageSection>
        ))}
      {editing?.kind === "rename" && (
        <EditTextDialog
          label={t("Title")}
          maxLength={MAX_TITLE}
          onClose={close}
          onSave={async (text) => {
            rename({ id: editing.id, model: editing.model, title: text, was: editing.title });
            return true;
          }}
          title={t("Rename")}
          value={editing.title}
        />
      )}
      {ordered && (
        <OrderDrawer
          items={ordered.items.map((item) => ({ id: item.id, label: item.title }))}
          onClose={close}
          onSave={ordered.save}
          title={ordered.title}
        />
      )}
      {children}
      {canEdit && course.teamOnly && course.outline === "ready" && <StudyCourseBar courseId={id} />}
    </DashboardChildPage>
  );
}
