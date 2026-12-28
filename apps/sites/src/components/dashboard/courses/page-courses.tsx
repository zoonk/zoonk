"use client";

import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { useExtracted } from "next-intl";
import { HiddenCourses } from "./hidden-courses";
import { type CourseMoves, PageCourseRow } from "./page-course-row";
import { type PageCoursesState, usePageCourses } from "./use-page-courses";

type Look = Pick<BrandAcademy, "color" | "language" | "waiting">;

function CourseRows({
  color,
  courses,
  hasLead = false,
  isNumbered = false,
  language,
  name,
  onHide,
  onReorder,
  waiting,
}: Look & {
  courses: readonly TeamCourse[];
  /** Its first course leads the page. */
  hasLead?: boolean;
  /** As a how-to list is. */
  isNumbered?: boolean;
  name: string;
  onHide: (id: string) => void;
  onReorder: (courses: readonly TeamCourse[], ids: readonly string[]) => void;
}) {
  const ids = courses.map(({ id }) => id);

  const toMoves = (index: number, course: TeamCourse): CourseMoves => {
    const moveTo = (place: number) =>
      onReorder(courses, ids.toSpliced(index, 1).toSpliced(place, 0, course.id));

    return {
      onDown: index < courses.length - 1 ? () => moveTo(index + 1) : undefined,
      onHide: () => onHide(course.placeId),
      onUp: index > 0 ? () => moveTo(index - 1) : undefined,
    };
  };

  return (
    <SortableList
      items={courses.map(({ id, title }) => ({ id, label: title }))}
      label={name}
      onReorder={(order) => onReorder(courses, order)}
      renderItem={({ id }, index) => {
        const course = courses.find((row) => row.id === id);

        return (
          course && (
            <PageCourseRow
              color={color}
              course={course}
              isAlone={courses.length === 1}
              isLead={hasLead && index === 0}
              isWaiting={waiting.includes(id)}
              language={language}
              moves={toMoves(index, course)}
              number={isNumbered ? index + 1 : undefined}
            />
          )
        );
      }}
      variant="rows"
    />
  );
}

/**
 * The page's own courses, in its order and with its pictures: each topic's, how to use each product,
 * and what's hidden at the end.
 */
export function PageCourses({
  children,
  saved,
  ...look
}: Look & {
  /** The company's other courses, over the ones it hid. */
  children?: React.ReactNode;
  saved: PageCoursesState;
}) {
  const t = useExtracted();
  const { hide, reorder, show, state } = usePageCourses(saved);
  const { hidden, howTo, loose, topics } = state;
  const edits = { ...look, onHide: hide, onReorder: reorder };
  const pageName = t("Courses");

  const toGuideName = (product: string) =>
    t({
      description:
        "Over the numbered courses that teach one product to someone who has it. {product} is its name, like “Halden Pump”.",
      message: "How to use {product}",
      values: { product },
    });

  const ideas = [...topics, { courses: loose, id: "others", name: null }].filter(
    ({ courses }) => courses.length > 0,
  );

  return (
    <>
      {ideas.map(({ courses, id, name }, index) => (
        <PageSection key={id}>
          {name && <PageSectionTitle lang={look.language}>{name}</PageSectionTitle>}
          <ListGroup>
            <CourseRows
              {...edits}
              courses={courses}
              hasLead={index === 0}
              name={name ?? pageName}
            />
          </ListGroup>
        </PageSection>
      ))}
      {howTo.map(({ courses, product }) => (
        <PageSection key={product.id}>
          <PageSectionTitle>{toGuideName(product.name)}</PageSectionTitle>
          <ListGroup>
            <CourseRows {...edits} courses={courses} isNumbered name={toGuideName(product.name)} />
          </ListGroup>
        </PageSection>
      ))}
      {children}
      {hidden.length > 0 && (
        <HiddenCourses color={look.color} courses={hidden} language={look.language} onShow={show} />
      )}
    </>
  );
}
