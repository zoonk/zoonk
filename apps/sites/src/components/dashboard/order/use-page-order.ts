"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";
import { type PageOrder, type PlacedCourse } from "@zoonk/core/brands/lessons/page-order";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { orderEdit } from "../order-edit";
import { useShowOnPage } from "../show-on-page";
import { usePublish } from "../use-publish";

type Lessons = readonly PlacedCourse[];

const toPlaces = (lessons: Lessons) => lessons.map(({ placeId }) => placeId);

/** Each list of the page's lessons, changed. */
function changeLists(order: PageOrder, change: (lessons: PlacedCourse[]) => PlacedCourse[]) {
  return {
    ...order,
    products: order.products.map(({ howTo, product, why }) => ({
      howTo: change(howTo),
      product,
      why: change(why),
    })),
  };
}

/** The page's lessons and topics, drawn as someone puts them before the server answers. */
export function usePageOrder({
  language,
  pageId,
  saved,
}: {
  language: string;
  pageId: string | null;
  saved: PageOrder;
}) {
  const t = useExtracted();
  const { publish } = usePublish();
  const { setShown } = useShowOnPage();
  const [order, draw] = useOptimistic(saved);
  const { topics } = order;

  function save({
    edits,
    message,
    next,
  }: {
    edits: readonly SeenEdit[];
    message: string;
    next: PageOrder;
  }) {
    if (edits.length > 0) {
      publish({
        message,
        onStart: () => draw(next),
        save: () => publishPagePartAction({ asOne: true, edits }),
      });
    }
  }

  function saveOrder({
    next,
    op,
    saved: was,
    wanted,
  }: {
    next: PageOrder;
    op: "setCourses" | "setTopics";
    saved: readonly string[];
    wanted: readonly string[];
  }) {
    save({
      edits: pageId ? orderEdit({ id: pageId, model: "BrandPage", op, saved: was, wanted }) : [],
      message: t("New order saved"),
      next,
    });
  }

  /** The lessons of one kind about one product trade places on their own. */
  function moveLessons(list: Lessons, ids: readonly string[]) {
    const moved = ids.flatMap((id) => list.find((lesson) => lesson.id === id) ?? []);

    saveOrder({
      next: changeLists(order, (lessons) => (lessons[0]?.id === list[0]?.id ? moved : lessons)),
      op: "setCourses",
      saved: toPlaces(list),
      wanted: toPlaces(moved),
    });
  }

  function moveTopics(ids: readonly string[]) {
    saveOrder({
      next: { ...order, topics: ids.flatMap((id) => topics.find((row) => row.id === id) ?? []) },
      op: "setTopics",
      saved: topics.map(({ id }) => id),
      wanted: ids,
    });
  }

  function setTopic({ placeId, topicId: was }: PlacedCourse, topicId: string | null) {
    const topic = topics.find(({ id }) => id === topicId);

    save({
      edits: [{ id: placeId, model: "AcademyCourse", set: { topicId }, was: { topicId: was } }],
      message: topic
        ? t({
            description:
              "Once a course moved to another topic of a company's page. {topic} is its name, like “Exams”.",
            message: "Moved to {topic}",
            values: { topic: topic.name ?? topic.elsewhere ?? "" },
          })
        : t({ description: "Once a course left its topic on a company's page.", message: "Moved" }),
      next: changeLists(order, (lessons) =>
        lessons.map((lesson) => (lesson.placeId === placeId ? { ...lesson, topicId } : lesson)),
      ),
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
          ...changeLists(order, (lessons) =>
            lessons.map((lesson) =>
              lesson.topicId === id ? { ...lesson, topicId: null } : lesson,
            ),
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
        draw(changeLists(order, (lessons) => lessons.filter(({ placeId }) => placeId !== id))),
      shown: false,
    });
  }

  function show(id: string) {
    setShown({
      id,
      onStart: () =>
        draw({ ...order, hidden: order.hidden.filter(({ placeId }) => placeId !== id) }),
      shown: true,
    });
  }

  return { hide, moveLessons, moveTopics, order, removeTopic, setTopic, show };
}
