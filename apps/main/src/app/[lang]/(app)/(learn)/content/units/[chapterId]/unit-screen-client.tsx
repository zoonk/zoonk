"use client";

import { MainAskTutor, type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { changeChapterLessonsAction } from "@/lib/learn/change-chapter-lessons-action";
import { useAreaPractice } from "@/lib/practice/use-area-practice";
import { useStartTestOut } from "@/lib/test-out/use-start-test-out";
import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { LanguageUnitScreen } from "@zoonk/learn/language/unit/language-unit-screen";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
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
  const startConversation = useOpenLanguageConversation();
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
        startConversation: (minutes) =>
          startConversation({ chapterId, goalId, kind: "practice", minutes }),
        startTestOut: async () =>
          goalId ? startTestOut({ goalId, scope: { chapterId } }) : { status: "failed" },
      }}
      ask={<MainAskTutor {...tutor} size="task" target={target} />}
      hrefs={{
        back: "/plan",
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
