"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandAcademy, type CourseList } from "@zoonk/core/brands/academy/get-brand-academy";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useShowOnPage } from "../show-on-page";
import { usePublish } from "../use-publish";

export type PageCoursesState = Pick<BrandAcademy, "firstCourses" | "hidden" | "shelves">;

function isSameList(left: CourseList, right: CourseList): boolean {
  return left.courses[0]?.id === right.courses[0]?.id;
}

function changeLists(
  { firstCourses, hidden, shelves }: PageCoursesState,
  change: (list: CourseList) => CourseList,
): PageCoursesState {
  const each = (lists: readonly CourseList[]) =>
    lists.map((list) => change(list)).filter(({ courses }) => courses.length > 0);

  return {
    firstCourses: each(firstCourses),
    hidden,
    shelves: shelves.map(({ courses, guides, ...shelf }) => ({
      ...shelf,
      courses: each(courses),
      guides: guides.map((guide) => ({ ...guide, lists: each(guide.lists) })),
    })),
  };
}

/** The page's courses as they'll be once each edit lands, which is live at once and can be undone. */
export function usePageCourses(saved: PageCoursesState) {
  const t = useExtracted();
  const { publish } = usePublish();
  const { setShown } = useShowOnPage();
  const [state, draw] = useOptimistic(saved);

  function reorder(list: CourseList, ids: readonly string[]) {
    const courses = ids.flatMap((id) => list.courses.find((course) => course.id === id) ?? []);

    publish({
      message: t("New order saved"),
      onStart: () =>
        draw(
          changeLists(state, (other) => (isSameList(other, list) ? { ...list, courses } : other)),
        ),
      save: () =>
        publishEditAction({
          id: list.shelfId,
          model: "AcademyShelf",
          setCourses: courses.map(({ placeId }) => placeId),
          was: { setCourses: list.courses.map(({ placeId }) => placeId) },
        }),
    });
  }

  function hide(id: string) {
    setShown({
      id,
      onStart: () =>
        draw(
          changeLists(state, (list) => ({
            ...list,
            courses: list.courses.filter(({ placeId }) => placeId !== id),
          })),
        ),
      shown: false,
    });
  }

  function show(id: string) {
    setShown({
      id,
      onStart: () =>
        draw({ ...state, hidden: state.hidden.filter(({ placeId }) => placeId !== id) }),
      shown: true,
    });
  }

  return { hide, reorder, show, state };
}
