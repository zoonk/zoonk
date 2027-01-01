"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useExtracted } from "next-intl";
import { AddPageLesson } from "./add-page-lesson";
import { AddPart, type PartPlace } from "./add-part";
import { ChapterMapDrawer } from "./chapter-map";
import { type CoursePart, EditPart } from "./edit-part";
import { NameChapter } from "./name-chapter";
import { OrderDrawer } from "./order-drawer";
import { type CourseEdits } from "./use-course-edits";
import { type SheetState } from "./use-sheets";

/** What a sheet over a course changes. */
export type Editing =
  | { chapterId: string; kind: "map" }
  | { chapterId: string; kind: "say" }
  | { chapterId: string | null; kind: "order" }
  | { kind: "add"; place: PartPlace }
  | { kind: "edit"; part: Pick<CoursePart, "id" | "model"> };

function findPart(course: BrandCourseDetail, { id, model }: Pick<CoursePart, "id" | "model">) {
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  const rows = { Chapter: course.chapters, Course: [course], Lesson: lessons }[model];
  const row = rows.find((part) => part.id === id);

  const isOpen = lessons.some((lesson) => lesson.id === id && lesson.state.status === "live");

  return (
    row && {
      isDraft: course.onPage?.isLive === false && !isOpen,
      part: { description: row.description, id, model, title: row.title },
    }
  );
}

export function OpenEditing({
  editing,
  edits: { course, orderChapters, orderLessons },
  sheet,
}: {
  editing: Editing;
  edits: CourseEdits;
  sheet: SheetState;
}) {
  const t = useExtracted();
  const { chapters, id, teamOnly } = course;

  if (editing.kind === "edit") {
    const part = findPart(course, editing.part);
    return part && <EditPart {...part} isPage={!teamOnly} sheet={sheet} />;
  }

  if (editing.kind === "add") {
    const { place } = editing;

    if (teamOnly) {
      return <AddPart courseId={id} place={place} sheet={sheet} />;
    }

    const chapter = place.kind === "lesson" && chapters.find((row) => row.id === place.chapterId);

    return chapter ? (
      <AddPageLesson chapter={chapter} courseId={id} sheet={sheet} />
    ) : (
      <NameChapter course={course} sheet={sheet} />
    );
  }

  const chapter = chapters.find((row) => row.id === editing.chapterId);

  if (editing.kind === "say") {
    return (
      chapter?.originalId && (
        <NameChapter course={course} originalId={chapter.originalId} sheet={sheet} />
      )
    );
  }

  if (editing.kind === "map") {
    return chapter?.map && <ChapterMapDrawer map={chapter.map} sheet={sheet} />;
  }

  return (
    sheet.isOpen && (
      <OrderDrawer
        items={(chapter?.lessons ?? chapters).map((item) => ({ id: item.id, label: item.title }))}
        onClose={sheet.onDone}
        onSave={chapter ? (ids) => orderLessons(chapter.id, ids) : orderChapters}
        title={chapter ? t("Order of the lessons") : t("Order of the chapters")}
      />
    )
  );
}
