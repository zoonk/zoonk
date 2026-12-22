"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { LanguageUnitScreen } from "@zoonk/learn/language/unit/language-unit-screen";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { MainAskTutor, type TutorViewer } from "@zoonk/learner-web/components/learn/main-ask-tutor";
import { callHref } from "@zoonk/learner-web/lib/language/call-href";
import { changeChapterLessonsAction } from "@zoonk/learner-web/lib/learn/change-chapter-lessons-action";
import { useAreaPractice } from "@zoonk/learner-web/lib/practice/use-area-practice";
import { useStartTestOut } from "@zoonk/learner-web/lib/test-out/use-start-test-out";
import { useMemo } from "react";

export function UnitScreenClient({
  tutor,
  unit,
  upNext,
}: {
  tutor: TutorViewer;
  unit: LanguageUnitView;
  upNext: boolean;
}) {
  const startTestOut = useStartTestOut();
  const practice = useAreaPractice();
  const { chapterId } = unit.unit;
  const goalId = unit.goalId ?? undefined;
  const target = useMemo(() => ({ chapterId, kind: "chapter" as const }), [chapterId]);

  return (
    <LanguageUnitScreen
      actions={{
        changeLessons: goalId
          ? (quote) => changeChapterLessonsAction({ chapterId, goalId, quote })
          : undefined,
        practice: async () =>
          goalId ? practice({ areaId: chapterId, goalId }) : "nothingToPractice",
        startTestOut: async () =>
          goalId ? startTestOut({ goalId, scope: { chapterId } }) : { status: "failed" },
      }}
      ask={<MainAskTutor {...tutor} size="task" target={target} />}
      hrefs={{
        back: "/plan",
        call: callHref({ from: "unit", source: { chapterId, goalId, kind: "practice" } }),
        lesson: (lessonId) => `/learn/${lessonId}`,
        pattern: (patternId) => `/pattern/${patternId}`,
        pronunciation: goalId ? `/pronunciation?goal=${goalId}` : "/pronunciation",
        unit: (unitId) => `/content/units/${unitId}`,
      }}
      renderLessonText={(text) => <RichTextBlocks text={text} />}
      unit={unit}
      upNext={upNext}
    />
  );
}
