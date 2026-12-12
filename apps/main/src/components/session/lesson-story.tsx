"use client";

import { MainFinishedChapterMaps } from "@/components/learn/main-finished-chapter-map";
import { getLevelCheckHref } from "@/lib/placement-test/level-check-href";
import { useContinueStudy } from "@/lib/session/use-study-navigation";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { LessonMoment } from "@zoonk/learn/session/lesson-moment";
import { LevelCheckOfferCard } from "@zoonk/learn/session/level-check-offer";
import { type LessonPlayerProviderProps } from "@zoonk/player/lesson/lesson-player-provider";
import { useState } from "react";
import { MainStoryHost } from "./main-story-host";

type LessonPlayerSlots = NonNullable<LessonPlayerProviderProps["slots"]>;
type LessonEnd = Parameters<NonNullable<LessonPlayerSlots["completion"]>>[0];

export function LessonStory({
  buddy,
  children,
  soundsEnabled,
}: {
  buddy: LearnBuddy | null;
  children: React.ReactNode;
  soundsEnabled: boolean;
}) {
  return (
    <MainFinishedChapterMaps>
      <MainStoryHost buddy={buddy} soundsEnabled={soundsEnabled}>
        {children}
      </MainStoryHost>
    </MainFinishedChapterMaps>
  );
}

export function SessionLessonMoment({
  buddy,
  end,
  lessonId,
}: {
  buddy: LearnBuddy | null;
  end: LessonEnd;
  lessonId: string;
}) {
  const { completion } = end;
  const [dismissed, setDismissed] = useState(false);

  const offer =
    !dismissed && completion.status === "saved" ? completion.result?.placementOffer : null;

  const continueStudy = useContinueStudy();

  return (
    <LessonMoment
      answers={{ correct: end.correctCount, total: end.correctCount + end.incorrectCount }}
      buddy={buddy}
      completion={completion}
      exitHref="/today"
      headerEnd={end.menu}
      lessonId={lessonId}
      offer={
        offer && (
          <LevelCheckOfferCard
            href={getLevelCheckHref(offer)}
            offer={offer}
            onDismiss={async () => {
              const saved = await end.onDismissOffer();

              if (saved) {
                setDismissed(true);
              }

              return saved;
            }}
          />
        )
      }
      onContinue={continueStudy}
      onRetry={end.onRetry}
    />
  );
}
