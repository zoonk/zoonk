"use client";

import {
  type BrandAcademy,
  type CourseList,
  type TeamCourse,
} from "@zoonk/core/brands/academy/get-brand-academy";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { useExtracted } from "next-intl";
import { HiddenCourses } from "./hidden-courses";
import { type CourseMoves, PageCourseRow } from "./page-course-row";
import { type PageCoursesState, usePageCourses } from "./use-page-courses";

type Look = Pick<BrandAcademy, "color" | "language" | "waiting">;

function swap(ids: readonly string[], index: number, other: number): string[] {
  return ids.map((id, position) => {
    if (position === index) {
      return ids[other] ?? id;
    }

    return position === other ? (ids[index] ?? id) : id;
  });
}

/** Courses that trade places with each other. */
function CourseRows({
  color,
  firstNumber,
  hasLead = false,
  language,
  list,
  name,
  onHide,
  onReorder,
  waiting,
}: Look & {
  /** Numbered from here on, as a how-to list is. */
  firstNumber?: number;
  /** Its first course leads the page. */
  hasLead?: boolean;
  list: CourseList;
  name: string;
  onHide: (id: string) => void;
  onReorder: (list: CourseList, ids: readonly string[]) => void;
}) {
  const { courses } = list;
  const ids = courses.map(({ id }) => id);

  const toMoves = (index: number, course: TeamCourse): CourseMoves => ({
    onDown:
      index < courses.length - 1 ? () => onReorder(list, swap(ids, index, index + 1)) : undefined,
    onHide: () => onHide(course.placeId),
    onUp: index > 0 ? () => onReorder(list, swap(ids, index, index - 1)) : undefined,
  });

  return (
    <SortableList
      items={courses.map(({ id, title }) => ({ id, label: title }))}
      label={name}
      onReorder={(order) => onReorder(list, order)}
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
              number={firstNumber === undefined ? undefined : firstNumber + index}
            />
          )
        );
      }}
      variant="rows"
    />
  );
}

/** How many courses come before each list, so a product's numbers go on from one to the next. */
function countBefore(lists: readonly CourseList[], index: number): number {
  return lists.slice(0, index).reduce((sum, { courses }) => sum + courses.length, 0);
}

/**
 * The page's own courses, in its order and with its pictures: each group of customers, how to use
 * each product, and what's hidden at the end.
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
  const { firstCourses, hidden, shelves } = state;
  const edits = { ...look, onHide: hide, onReorder: reorder };
  const pageName = t("Courses");

  const listed = shelves.flatMap(({ guides }) => guides).filter(({ lists }) => lists.length > 0);

  const toGuideName = (product: string) =>
    t({
      description:
        "Over the numbered courses that teach one product to someone who has it. {product} is its name, like “Halden Pump”.",
      message: "How to use {product}",
      values: { product },
    });

  /** As on the page: where several products have a list, each one's name says enough. */
  const toGuideTitle = (product: string) => (listed.length > 1 ? product : toGuideName(product));

  const startName = t({
    description:
      "Over the first courses for people who just got one of a company's products, one card for each.",
    message: "Get started",
  });

  return (
    <>
      {shelves.flatMap(({ courses, guides, id, title }, index) => {
        const name = shelves.length > 1 ? title : null;

        return [
          courses.length > 0 && (
            <PageSection key={id}>
              {name && <PageSectionTitle lang={look.language}>{name}</PageSectionTitle>}
              {courses.map((list) => (
                <ListGroup key={list.shelfId}>
                  <CourseRows
                    {...edits}
                    hasLead={index === 0}
                    list={list}
                    name={name ?? pageName}
                  />
                </ListGroup>
              ))}
            </PageSection>
          ),
          ...guides
            .filter(({ lists }) => lists.length > 0)
            .map(({ lists, product }) => (
              <PageSection key={`${id}:${product.id}`}>
                <PageSectionTitle>{toGuideTitle(product.name)}</PageSectionTitle>
                {lists.map((list, position) => (
                  <ListGroup key={list.shelfId}>
                    <CourseRows
                      {...edits}
                      firstNumber={countBefore(lists, position) + 1}
                      list={list}
                      name={toGuideName(product.name)}
                    />
                  </ListGroup>
                ))}
              </PageSection>
            )),
        ];
      })}
      {firstCourses.length > 0 && (
        <PageSection>
          <PageSectionTitle>{startName}</PageSectionTitle>
          <div className="flex flex-col divide-y">
            {firstCourses.map((list) => (
              <ListGroup key={`${list.shelfId}:${list.product.id}`}>
                <CourseRows {...edits} list={list} name={toGuideName(list.product.name)} />
              </ListGroup>
            ))}
          </div>
        </PageSection>
      )}
      {children}
      {hidden.length > 0 && (
        <HiddenCourses color={look.color} courses={hidden} language={look.language} onShow={show} />
      )}
    </>
  );
}
