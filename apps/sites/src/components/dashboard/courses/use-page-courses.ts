"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";
import { type SortableMove } from "@zoonk/learn/_components/sortable-groups";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useShowOnPage } from "../show-on-page";
import { usePublish } from "../use-publish";
import { orderEdit } from "../order-edit";
import { type PageCoursesState, changeLists, moveCourse } from "./move-course";

/** The page's courses and topics, drawn as someone puts them before the server answers. */
export function usePageCourses({ language, saved }: { language: string; saved: PageCoursesState }) {
  const t = useExtracted();
  const { publish } = usePublish();
  const { setShown } = useShowOnPage();
  const [state, draw] = useOptimistic(saved);
  const { pageId, topics } = state;

  function save({
    edits,
    message,
    next,
  }: {
    edits: readonly SeenEdit[];
    message: string;
    next: PageCoursesState;
  }) {
    if (edits.length > 0) {
      publish({
        message,
        onStart: () => draw(next),
        save: () => publishPagePartAction({ asOne: true, edits }),
      });
    }
  }

  function move(place: SortableMove) {
    const result = moveCourse(state, place);
    const topic = topics.find(({ id }) => id === place.groupId);
    const isNewTopic = topic && topic.courses.every(({ id }) => id !== place.id);

    if (result) {
      save({
        edits: result.edits,
        message: isNewTopic
          ? t({
              description:
                "Once a course moved to another topic of a company's page. {topic} is its name, like “Exams”.",
              message: "Moved to {topic}",
              values: { topic: topic.name ?? topic.elsewhere ?? "" },
            })
          : t("New order saved"),
        next: result.moved,
      });
    }
  }

  /** How to use one product, whose courses trade places on their own. */
  function reorderHowTo(list: readonly TeamCourse[], ids: readonly string[]) {
    const courses = ids.flatMap((id) => list.find((course) => course.id === id) ?? []);
    const toPlaces = (rows: readonly TeamCourse[]) => rows.map(({ placeId }) => placeId);

    save({
      edits: pageId
        ? orderEdit({
            id: pageId,
            model: "BrandPage",
            op: "setCourses",
            saved: toPlaces(list),
            wanted: toPlaces(courses),
          })
        : [],
      message: t("New order saved"),
      next: changeLists(state, (other) => (other[0]?.id === list[0]?.id ? courses : other)),
    });
  }

  function moveTopic(id: string, by: -1 | 1) {
    const index = topics.findIndex((topic) => topic.id === id);
    const moved = topics.toSpliced(index, 1).toSpliced(index + by, 0, ...topics.slice(index, index + 1));
    const toIds = (rows: typeof topics) => rows.map((topic) => topic.id);

    save({
      edits: pageId
        ? orderEdit({ id: pageId, model: "BrandPage", op: "setTopics", saved: toIds(topics), wanted: toIds(moved) })
        : [],
      message: t("New order saved"),
      next: { ...state, topics: moved },
    });
  }

  function removeTopic(id: string) {
    const topic = topics.find((row) => row.id === id);

    if (topic) {
      save({
        edits: [{ id, model: "BrandTopic", remove: true, was: { [language]: topic.name } }],
        message: t({
          description:
            "Once someone took a topic off a company's page. Its courses are still there, on no topic.",
          message: "Topic removed",
        }),
        next: {
          ...state,
          loose: [...state.loose, ...topic.courses].toSorted(
            (one, other) => state.ideas.indexOf(one.placeId) - state.ideas.indexOf(other.placeId),
          ),
          topics: topics.filter((row) => row !== topic),
        },
      });
    }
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

  return { hide, move, moveTopic, removeTopic, reorderHowTo, show, state };
}
