"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { PageLanguages } from "../your-page/page-languages";
import { CourseWordsBar, CourseWordsForm, useCourseWords } from "./course-words";

/** The lessons the page names, before anyone starts the course and they're written. */
function PromisedLessons({ language, lessons }: { language: string; lessons: readonly string[] }) {
  return (
    <ListGroup as="ol">
      {lessons.map((lesson, index) => (
        <li key={lesson}>
          <ListRow>
            <ListRowLeading className="text-muted-foreground justify-end font-mono text-xs tabular-nums">
              {index + 1}
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle lang={language}>{lesson}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

type FrameProps = Pick<
  React.ComponentProps<typeof PlaceChildPage>,
  "actions" | "bar" | "children" | "header" | "title"
>;

export function CourseFrame(props: FrameProps) {
  const t = useExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      {...props}
    />
  );
}

/** A course customers find on the page: as they see it, its words changed in place. */
export function PageCourseFrame({
  children,
  color,
  course,
  ...frame
}: Omit<FrameProps, "bar" | "header" | "title"> & {
  color: string | null;
  course: BrandCourseDetail & { onPage: NonNullable<BrandCourseDetail["onPage"]> };
}) {
  const words = useCourseWords({ course });
  const { imageUrl, versions } = course.onPage;
  const language = versions.find(({ id }) => id === course.id)?.language ?? "en";

  return (
    <CourseFrame
      {...frame}
      bar={<CourseWordsBar words={words} />}
      header={
        <div className="flex flex-col gap-6">
          <PageLanguages
            current={language}
            pages={versions.map((version) => ({
              href: `/dashboard/courses/${version.id}`,
              language: version.language,
            }))}
          />
          <CourseWordsForm color={color} imageUrl={imageUrl} language={language} words={words} />
        </div>
      }
    >
      {course.outline === "promised" ? (
        <PromisedLessons language={language} lessons={course.onPage.lessons} />
      ) : (
        children
      )}
    </CourseFrame>
  );
}
