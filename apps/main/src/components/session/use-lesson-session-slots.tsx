"use client";

import { MainFinishedChapterMaps } from "@/components/learn/main-finished-chapter-map";
import { useRouter } from "@/i18n/navigation";
import { getLevelCheckHref } from "@/lib/placement-test/level-check-href";
import { useStudyNavigation } from "@/lib/session/use-study-navigation";
import { useStartTestOut } from "@/lib/test-out/use-start-test-out";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { LessonMoment } from "@zoonk/learn/session/lesson-moment";
import { LevelCheckOfferCard } from "@zoonk/learn/session/level-check-offer";
import { type LessonPlayerProviderProps } from "@zoonk/player/lesson/lesson-player-provider";
import { useEffect, useMemo, useState } from "react";
import { MainStoryHost } from "./main-story-host";

type LessonPlayerSlots = NonNullable<LessonPlayerProviderProps["slots"]>;
type LessonEnd = Parameters<NonNullable<LessonPlayerSlots["completion"]>>[0];

/**
 * A lesson's end tells its story from Main: what it marks as seen, plays and links to, and, in the
 * day's session, Up next as its last screen. The session screen's frame is static, so it's
 * prefetched for the step that opens there.
 */
export function useLessonStorySlots({
  buddy,
  inSession,
  lessonId,
}: {
  buddy: LearnBuddy | null;
  inSession: boolean;
  lessonId: string;
}): Pick<LessonPlayerSlots, "completion" | "completionProviders"> {
  const router = useRouter();

  useEffect(() => {
    if (inSession) {
      router.prefetch("/session");
    }
  }, [inSession, router]);

  return useMemo(() => {
    const providers = (story: React.ReactNode, soundsEnabled: boolean) => (
      <MainFinishedChapterMaps>
        <MainStoryHost buddy={buddy} soundsEnabled={soundsEnabled}>
          {story}
        </MainStoryHost>
      </MainFinishedChapterMaps>
    );

    if (!inSession) {
      return { completionProviders: providers };
    }

    return {
      completion: (end) =>
        providers(
          <SessionLessonMoment buddy={buddy} end={end} lessonId={lessonId} />,
          end.soundsEnabled,
        ),
    };
  }, [buddy, inSession, lessonId]);
}

function SessionLessonMoment({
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

  const moment = completion.result?.studyBlock;
  const navigation = useStudyNavigation(moment?.sessionId ?? "");
  const startTestOut = useStartTestOut();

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
      onContinue={navigation.continueSession}
      onRetry={end.onRetry}
      onStartTestOut={(chapterId) =>
        moment?.goalId
          ? startTestOut({ chapterId, fromSession: true, goalId: moment.goalId })
          : Promise.resolve({ status: "failed" })
      }
    />
  );
}
