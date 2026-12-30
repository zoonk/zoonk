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
      {children}
    </CourseFrame>
  );
}
