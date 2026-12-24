"use client";

import { type ListedCourse } from "@zoonk/core/brands/courses/list-brand-courses";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ShowCourseButton, useShowOnPage } from "../show-on-page";
import { WaitingDot } from "./waiting-dot";

function OtherCourse({ course }: { course: ListedCourse }) {
  const t = useExtracted();
  const { setShown, showing } = useShowOnPage();
  const { canShow, hasWaiting, id, language, people, teamOnly, title } = course;

  const href = `/dashboard/courses/${id}`;

  const content = (
    <>
      <ListRowIcon>
        <BookOpenIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle lang={language}>
          {title}
          {hasWaiting && <WaitingDot />}
        </ListRowTitle>
      </ListRowContent>
      {!teamOnly && people > 0 && (
        <ListRowTrailing>
          {t("{count, plural, one {# person} other {# people}}", { count: people })}
        </ListRowTrailing>
      )}
    </>
  );

  if (!canShow) {
    return <ListRowLink href={href}>{content}</ListRowLink>;
  }

  return (
    <ListRowLinkWithAction
      action={
        <ShowCourseButton
          busy={showing}
          onClick={() => setShown({ id, shown: true })}
          title={title}
        />
      }
      href={href}
    >
      {content}
    </ListRowLinkWithAction>
  );
}

/** The company's courses customers don't find on its page: the ones it could show, then its team's. */
export function OtherCourses({ courses }: { courses: readonly ListedCourse[] }) {
  const t = useExtracted();

  const parts = [
    {
      courses: courses.filter(({ teamOnly }) => !teamOnly),
      title: t({
        description: "Title of a company's courses that customers can't see on its page yet.",
        message: "Not on your page",
      }),
    },
    { courses: courses.filter(({ teamOnly }) => teamOnly), title: t("Your team only") },
  ];

  return parts
    .filter((part) => part.courses.length > 0)
    .map((part) => (
      <PageSection key={part.title}>
        <PageSectionTitle>{part.title}</PageSectionTitle>
        <ListGroup>
          {part.courses.map((course) => (
            <OtherCourse course={course} key={course.id} />
          ))}
        </ListGroup>
      </PageSection>
    ));
}
