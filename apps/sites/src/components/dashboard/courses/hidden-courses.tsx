"use client";

import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import {
  LIST_ROW_CLASS,
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
    <PageSection aria-label={title}>
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ListRowIcon>
            <EyeOffIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{courses.length}</ListRowTrailing>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListGroup as="ul" className="border-t">
            {courses.map((course) => (
              <HiddenCourse
                color={color}
                course={course}
                key={course.id}
                language={language}
                onShow={onShow}
              />
            ))}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </PageSection>
  );
}
