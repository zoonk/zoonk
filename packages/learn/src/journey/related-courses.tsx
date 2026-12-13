"use client";

import { type NextLevelOffer } from "@zoonk/core/sets/set-contract";
import { LibraryIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";

type CourseLink = Extract<NextLevelOffer, { kind: "related" }>["courses"][number];

export function RelatedCourses({
  courseHref,
  offer,
}: {
  courseHref: (course: CourseLink) => string;
  offer: NextLevelOffer | null;
}) {
  const t = useExtracted();

  const field = offer?.kind === "level" ? offer.field : null;
  const related = offer?.kind === "related" ? offer.courses : [];
  const courses = field ? [field] : related;

  if (courses.length === 0) {
    return null;
  }

  return (
    <nav aria-label={t("Related courses")}>
      <ListGroup>
        {courses.map((course) => (
          <ListRowLink href={courseHref(course)} key={course.courseId}>
            <ListRowLeading>
              <ListRowIcon>
                <LibraryIcon />
              </ListRowIcon>
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{course.title}</ListRowTitle>
              {field && <ListRowDescription>{t("See the full course")}</ListRowDescription>}
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </nav>
  );
}
