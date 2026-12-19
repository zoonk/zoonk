import { callHref } from "@repo/apps/main/src/lib/language/call-href.ts";
import { toPracticeCallLengths } from "@repo/packages/core/src/language/conversations/_utils/call-lengths.ts";
import { LanguageUnitScreen } from "@repo/packages/learn/src/language/unit/language-unit-screen.tsx";
import { AskTutor } from "@repo/packages/player/src/questions/ask-tutor.tsx";
import { type ComponentProps } from "react";
// The language goal's unit page (/content/units/[chapterId]) for story.language.units[0].
import { Link } from "../learn/common";
import { actions } from "../learn/common";
import { story, type Lang } from "../story";
import { AppFrame, DEFAULT_BUDDY_VIEW } from "./shell";

type Props = ComponentProps<typeof LanguageUnitScreen>;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const FAKE_TUTOR = {
  buddy: DEFAULT_BUDDY_VIEW,
  canAsk: true,
  connection: { apiUrl: "http://localhost", getHeaders: async () => ({}) },
  navigation: {
    linkComponent: Link,
    loginHref: "/login",
    renderMemoryUpdate: () => null,
    subscriptionHref: "/subscription",
  },
};

export function unitView(lang: Lang, index = 0): Props["unit"] {
  const language = story[lang].language;
  const [title, objective] = language.units[index] ?? language.units[0];

  return {
    canTestOut: false,
    conversation: {
      character: { name: language.call.character, role: language.call.role },
      ...toPracticeCallLengths({ left: null, tier: "plus" }),
      paused: false,
    },
    goalId: id(1),
    grammarTips: [],
    lessons: [],
    mistakes: [],
    pattern: { id: id(2), kind: "pattern", title: language.pattern.title },
    pronunciation: { count: 1, words: [language.word.word] },
    summaries: [],
    unit: {
      chapterId: id(3),
      description: objective,
      levelRange: "A1–A2",
      nextChapterId: null,
      objectives: [objective],
      position: index + 1,
      title,
    },
    words: { count: language.call.words.length, sample: [...language.call.words] },
  };
}

export function LanguageUnit({ lang, q }: { lang: Lang; q: URLSearchParams }) {
  const index = Number(q.get("unit") ?? 0);
  const unit = unitView(lang, index);

  return (
    <AppFrame goal="language" lang={lang} tab="journey" topBar={false}>
      <LanguageUnitScreen
        actions={actions<Props["actions"]>({})}
        ask={
          <AskTutor
            size="task"
            target={{ chapterId: unit.unit.chapterId, kind: "chapter" }}
            tutor={FAKE_TUTOR}
          />
        }
        hrefs={{
          back: "/plan",
          call: callHref({
            from: "unit",
            source: {
              chapterId: unit.unit.chapterId,
              goalId: unit.goalId ?? undefined,
              kind: "practice",
            },
          }),
          lesson: (lessonId: string) => `/learn/${lessonId}`,
          pattern: (patternId: string) => `/pattern/${patternId}`,
          pronunciation: unit.goalId ? `/pronunciation?goal=${unit.goalId}` : "/pronunciation",
          unit: (chapterId: string) => `/content/units/${chapterId}`,
        }}
        renderLessonText={(text: string) => <p>{text}</p>}
        unit={unit}
        upNext
      />
    </AppFrame>
  );
}
