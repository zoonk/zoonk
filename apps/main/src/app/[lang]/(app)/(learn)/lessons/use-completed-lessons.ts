"use client";

import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { getFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useMemo, useState } from "react";

export type LessonPage = {
  filter: CompletedLessonFilter | null;
  lessons: CompletedLesson[];
  nextCursor: string | null;
};

type Query = { goalId?: string; group: string | null };
type List = { page: LessonPage | null; request: "idle" | "busy" | "failed" };

async function readPage({
  cursor,
  goalId,
  group,
}: Query & { cursor: string | null }): Promise<LessonPage | null> {
  const query = new URLSearchParams(goalId ? { goalId } : {});

  if (group) {
    query.set("group", group);
  }

  if (cursor) {
    query.set("cursor", cursor);
  }

  const contract = safeAsync(() => import("@zoonk/core/completed-lessons/contract"));
  const response = await getFromBrowser(`/v1/me/completed-lessons?${query}`);

  if (!response?.ok) {
    return null;
  }

  const { data: json } = await safeAsync<unknown>(() => response.json());
  const { data: schemas } = await contract;
  const body = schemas?.completedLessonPageSchema.safeParse(json).data;

  return body
    ? { filter: body.filter, lessons: body.data, nextCursor: body.pagination.nextCursor }
    : null;
}

function uniqueLessons(lessons: CompletedLesson[]) {
  return [...new Map(lessons.map((lesson) => [lesson.lessonId, lesson])).values()];
}

function initialLists(first: LessonPage) {
  const lists = new Map<string | null, List>([[null, { page: first, request: "idle" }]]);

  for (const group of first.filter?.groups ?? []) {
    const lessons = first.lessons.filter((lesson) => lesson.group === group.key);

    if (lessons.length === group.lessons) {
      lists.set(group.key, { page: { ...first, lessons, nextCursor: null }, request: "idle" });
    }
  }

  return lists;
}

export function useCompletedLessons({ first, goalId, group }: Query & { first: LessonPage }) {
  const selected = first.filter?.groups.find((item) => item.key === group);
  const [served, setServed] = useState(first);
  const [lists, setLists] = useState(() => initialLists(first));

  if (served !== first) {
    setServed(first);
    setLists(initialLists(first));
  }

  const list = lists.get(selected?.key ?? null);
  const page = list?.page;

  const completed = useMemo(
    () => uniqueLessons([...lists.values()].flatMap((item) => item.page?.lessons ?? [])),
    [lists],
  );

  const busy = !list || list.request === "busy";

  useEffect(() => {
    if (!busy) {
      return;
    }

    const key = selected?.key ?? null;
    let active = true;

    void readPage({ cursor: page?.nextCursor ?? null, goalId, group: key }).then((next) => {
      if (!active) {
        return;
      }

      const updated: List = next
        ? {
            page: { ...next, lessons: uniqueLessons([...(page?.lessons ?? []), ...next.lessons]) },
            request: "idle",
          }
        : { page: page ?? null, request: "failed" };

      setLists((current) => new Map(current).set(key, updated));
    });

    return () => {
      active = false;
    };
  }, [busy, goalId, page, selected]);

  function show() {
    setLists((current) =>
      new Map(current).set(selected?.key ?? null, { page: page ?? null, request: "busy" }),
    );
  }

  return {
    completed,
    filter: page ? page.filter : first.filter,
    group: selected?.key ?? null,
    list: {
      lessons: page?.lessons ?? [],
      more: page && !page.nextCursor ? null : { busy, failed: list?.request === "failed", show },
    },
  };
}
