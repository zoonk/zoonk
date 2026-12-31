"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useExtracted } from "next-intl";
import { DashboardChildPage } from "../dashboard-page";
import { PageLanguages } from "../your-page/page-languages";
import { CourseWordsBar, CourseWordsForm, useCourseWords } from "./course-words";

type FrameProps = Pick<
  React.ComponentProps<typeof DashboardChildPage>,
  "actions" | "bar" | "children" | "header" | "title"
>;

export function CourseFrame(props: FrameProps) {
  const t = useExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      className="gap-10"
      measure="column"
      {...props}
    />
  );
}

/** A course of the page: its words changed where they're read, and its own way onto the page. */
export function PageCourseFrame({
  bar,
  canEdit,
  children,
  course,
  ...frame
}: Omit<FrameProps, "header" | "title"> & {
  canEdit: boolean;
  course: BrandCourseDetail & { onPage: NonNullable<BrandCourseDetail["onPage"]> };
}) {
  const words = useCourseWords({ course });
  const { language, onPage } = course;

  return (
    <CourseFrame
      {...frame}
      bar={words.isChanged ? <CourseWordsBar isLive={onPage.isLive} words={words} /> : bar}
      header={
        <div className="flex flex-col gap-6">
          <PageLanguages
            current={language}
            pages={onPage.versions.map((version) => ({
              href: `/dashboard/courses/${version.id}`,
              language: version.language,
            }))}
          />
          <CourseWordsForm canEdit={canEdit} language={language} onPage={onPage} words={words} />
        </div>
      }
    >
      {children}
    </CourseFrame>
  );
}
