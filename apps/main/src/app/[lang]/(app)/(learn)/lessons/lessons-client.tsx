"use client";

import { getLessonAgainHref } from "@/lib/public/public-hrefs";
import { saveLessonIn } from "@/lib/saved-lessons/save-lesson";
import {
  type CompletedLesson,
  type CompletedLessonFilter,
} from "@zoonk/core/completed-lessons/contract";
import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import {
  type LessonsHrefs,
  LessonsScreen,
  readLessonsTab,
} from "@zoonk/learn/lessons/lessons-screen";
import { useSearchParams } from "next/navigation";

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
  completed,
  filter,
  goalId,
  saved,
}: {
  completed: CompletedLesson[];
  filter: CompletedLessonFilter | null;
  goalId?: string;
  saved: SavedLesson[];
}) {
  const query = useSearchParams();

  return (
    <LessonsScreen
      completed={completed}
      filter={filter}
      group={query.get("group")}
      hrefs={HREFS}
      save={goalId ? saveLessonIn(goalId) : null}
      saved={saved}
      tab={readLessonsTab(query.get("tab"))}
    />
  );
}
