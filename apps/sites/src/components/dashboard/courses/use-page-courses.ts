"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandAcademy, type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useShowOnPage } from "../show-on-page";
import { usePublish } from "../use-publish";

export type PageCoursesState = Pick<
  BrandAcademy,
  "hidden" | "howTo" | "loose" | "pageId" | "topics"
>;

type Change = (courses: readonly TeamCourse[]) => TeamCourse[];

function changeLists(state: PageCoursesState, change: Change): PageCoursesState {
  const each = <List extends { courses: TeamCourse[] }>(lists: readonly List[]) =>
    lists.map((list) => ({ ...list, courses: change(list.courses) }));

  return {
    ...state,
    howTo: each(state.howTo).filter(({ courses }) => courses.length > 0),
    loose: change(state.loose),
    topics: each(state.topics),
  };
}

export function usePageCourses(saved: PageCoursesState) {
  const t = useExtracted();
  const { publish } = usePublish();
  const { setShown } = useShowOnPage();
  const [state, draw] = useOptimistic(saved);

  function reorder(list: readonly TeamCourse[], ids: readonly string[]) {
    const courses = ids.flatMap((id) => list.find((course) => course.id === id) ?? []);

    publish({
      message: t("New order saved"),
      onStart: () =>
        draw(changeLists(state, (other) => (other[0]?.id === list[0]?.id ? courses : [...other]))),
      save: () =>
        publishEditAction({
          id: saved.pageId ?? "",
          model: "BrandPage",
          setCourses: courses.map(({ placeId }) => placeId),
          was: { setCourses: list.map(({ placeId }) => placeId) },
        }),
    });
  }

  function hide(id: string) {
    setShown({
      id,
      onStart: () =>
        draw(changeLists(state, (courses) => courses.filter(({ placeId }) => placeId !== id))),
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
