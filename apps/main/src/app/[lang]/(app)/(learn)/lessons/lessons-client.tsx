"use client";

import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import {
  type LessonsHrefs,
  LessonsScreen,
  readLessonsTab,
} from "@zoonk/learn/lessons/lessons-screen";
import { getLessonAgainHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { saveLessonIn } from "@zoonk/learner-web/lib/saved-lessons/save-lesson";
import { useSearchParams } from "next/navigation";
import { type LessonPage, useCompletedLessons } from "./use-completed-lessons";

const PAGE = "/lessons";
const SAVED = "/lessons?tab=saved";

const HREFS: LessonsHrefs = {
  back: "/today",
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
