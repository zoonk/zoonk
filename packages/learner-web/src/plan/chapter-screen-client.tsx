"use client";

import { type ChapterMindMapView } from "@zoonk/core/mind-maps/mind-map-contract";
import { type ChapterView } from "@zoonk/core/view-models/chapter/chapter-contract";
import { type ChapterHrefs, ChapterScreen } from "@zoonk/learn/chapter/chapter-screen";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useMemo } from "react";
import { LearnerAskTutor, type TutorViewer } from "../components/learn/learner-ask-tutor";
import { changeChapterLessonsAction } from "../lib/learn/change-chapter-lessons-action";
import { useMindMapActions } from "../lib/mind-maps/use-mind-map-actions";
import { useAreaPractice } from "../lib/practice/use-area-practice";
import { useStartTestOut } from "../lib/test-out/use-start-test-out";

const CHAPTER_HREFS: ChapterHrefs = {
  back: "/plan",
  chapterBasePath: "/content/chapters",
  lessonBasePath: "/learn",
};

type ChapterBack = { href: string; label: string };

export function ChapterScreenClient({
  back,
  chapter,
  mindMap,
  plus,
  tutor,
}: {
  back: ChapterBack | null;
  chapter: ChapterView;
  mindMap: ChapterMindMapView | null;
  plus: boolean;
  tutor: TutorViewer;
}) {
  const practice = useAreaPractice();
  const startTestOut = useStartTestOut();
  const mindMapActions = useMindMapActions(chapter.goal.id);
  const { chapterId } = chapter.chapter;
  const target = useMemo(() => ({ chapterId, kind: "chapter" as const }), [chapterId]);

  return (
    <ChapterScreen
      actions={{
        changeLessons: (quote) =>
          changeChapterLessonsAction({ chapterId, goalId: chapter.goal.id, quote }),
        practice: () => practice({ areaId: chapterId, goalId: chapter.goal.id }),
        startTestOut: () => startTestOut({ goalId: chapter.goal.id, scope: { chapterId } }),
      }}
      ask={<LearnerAskTutor {...tutor} size="task" target={target} />}
      chapter={chapter}
      hrefs={back ? { ...CHAPTER_HREFS, back: back.href, backLabel: back.label } : CHAPTER_HREFS}
      mindMap={mindMap && { actions: mindMapActions, plus, view: mindMap }}
      renderLessonText={(text) => <LessonRichText text={text} />}
    />
  );
}
