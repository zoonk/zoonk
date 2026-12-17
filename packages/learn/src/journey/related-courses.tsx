"use client";

import { type NextLevelOffer } from "@zoonk/core/goals/next-level-offer-contract";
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

export function getOfferedCourses(offer: NextLevelOffer | null): CourseLink[] {
  if (offer?.kind === "related") {
    return offer.courses;
  }

  return offer?.kind === "level" && offer.field ? [offer.field] : [];
}

export function RelatedCourses({
  courseHref,
  offer,
}: {
  courseHref: (course: CourseLink) => string;
  offer: NextLevelOffer | null;
}) {
  const t = useExtracted();

  const courses = getOfferedCourses(offer);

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
              {offer?.kind === "level" && (
                <ListRowDescription>{t("See the full course")}</ListRowDescription>
              )}
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </nav>
  );
}
