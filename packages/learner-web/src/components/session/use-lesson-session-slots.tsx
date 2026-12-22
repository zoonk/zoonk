"use client";

import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { storyScreens } from "@zoonk/learn/session/story/load-story-screens";
import { type LessonPlayerProviderProps } from "@zoonk/player/lesson/lesson-player-provider";
import dynamic from "next/dynamic";
import { useEffect, useMemo } from "react";
import { useRouter } from "../../i18n/navigation";
import { storyUpNext } from "./lazy-story-up-next";

type LessonPlayerSlots = NonNullable<LessonPlayerProviderProps["slots"]>;

const MainStoryHost = dynamic(() => import("./main-story-host").then((mod) => mod.MainStoryHost));

const SessionLessonMoment = dynamic(() =>
  import("./lesson-story").then((mod) => mod.SessionLessonMoment),
);

/**
 * A lesson's end tells its story from Main: what it marks as seen, plays and links to, and, for a
 * stop of the goal's path, Up next as its last screen. The session screen's frame is static, so it's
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
    function warmEnding() {
      void import("./lesson-story").catch(() => null);
      void import("./main-story-host").catch(() => null);
      void storyScreens.load();
      void storyUpNext.load();

      if (inSession) {
        router.prefetch("/session");
      }
    }

    if (navigator.onLine) {
      warmEnding();
      return;
    }

    globalThis.addEventListener("online", warmEnding, { once: true });
    return () => globalThis.removeEventListener("online", warmEnding);
  }, [inSession, router]);

  return useMemo(() => {
    const providers = (story: React.ReactNode, soundsEnabled: boolean) => (
      <MainStoryHost buddy={buddy} soundsEnabled={soundsEnabled}>
        {story}
      </MainStoryHost>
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
