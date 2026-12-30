"use client";

import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { LIST_ROW_CLASS, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FoldedRows } from "../folded-rows";
import { ShowCourseButton } from "../show-on-page";

type Look = Pick<BrandAcademy, "color" | "language">;

function HiddenCourse({
  color,
  course: { imageUrl, placeId, title },
  language,
  onShow,
}: Look & { course: TeamCourse; onShow: (id: string) => void }) {
  return (
    <li className={cn(LIST_ROW_CLASS, "items-center")}>
      <CoursePicture
        className="my-2 size-14 rounded-lg opacity-60"
        color={color}
        imageUrl={imageUrl}
      />
      <ListRowContent>
        <ListRowTitle className="text-muted-foreground" lang={language}>
          {title}
        </ListRowTitle>
      </ListRowContent>
      <ShowCourseButton onClick={() => onShow(placeId)} title={title} />
    </li>
  );
}

/** What the company took off its page, each one press from where it was. */
export function HiddenCourses({
  color,
  courses,
  language,
  onShow,
}: Look & { courses: readonly TeamCourse[]; onShow: (id: string) => void }) {
  const t = useExtracted();

  const title = t({
    description: "Title of the folded list of courses a company took off its page.",
    message: "Hidden",
  });

  return (
    <FoldedRows count={courses.length} icon={<EyeOffIcon aria-hidden="true" />} title={title}>
      {courses.map((course) => (
        <HiddenCourse
          color={color}
          course={course}
          key={course.id}
          language={language}
          onShow={onShow}
        />
      ))}
    </FoldedRows>
  );
}
