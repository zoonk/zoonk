"use client";

import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import {
  type LessonsHrefs,
  LessonsScreen,
  readLessonsTab,
} from "@zoonk/learn/lessons/lessons-screen";
import { useSearchParams } from "next/navigation";
import { getLessonAgainHref } from "../lib/lessons/lesson-origin";
import { MENU_URLS } from "../lib/menu-urls";
import { saveLessonIn } from "../lib/saved-lessons/save-lesson";
import { type LessonPage, useCompletedLessons } from "./use-completed-lessons";

const PAGE = "/lessons";
const SAVED = "/lessons?tab=saved";

const HREFS: LessonsHrefs = {
  back: MENU_URLS.practice,
  completed: {
    group: (group) => (group ? `${PAGE}?${new URLSearchParams({ group })}` : PAGE),
    lesson: (lessonId) => getLessonAgainHref({ lessonId, origin: PAGE }),
  },
  savedLesson: (lessonId) => getLessonAgainHref({ lessonId, origin: SAVED }),
  tab: (tab) => (tab === "saved" ? SAVED : PAGE),
};

export function LessonsClient({
  first,
  goalId,
  saved,
}: {
  first: LessonPage;
  goalId?: string;
  saved: SavedLesson[];
}) {
  const query = useSearchParams();
  const completed = useCompletedLessons({ first, goalId, group: query.get("group") });
  const save = goalId ? saveLessonIn(goalId) : null;

  return (
    <LessonsScreen
      {...completed}
      hrefs={HREFS}
      save={save}
      saved={saved}
      tab={readLessonsTab(query.get("tab"))}
    />
  );
}
