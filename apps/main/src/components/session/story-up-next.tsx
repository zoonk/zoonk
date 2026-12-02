"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { getCompletionLessonHref } from "@/lib/session/lesson-opening";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { openStudyBlockAction } from "@/lib/session/study-session-actions";
import {
  getSessionHref,
  useOpenDestination,
  useStudyNavigation,
} from "@/lib/session/use-study-navigation";
import { getAlternativeStudyBlockPosition } from "@zoonk/core/sessions/alternative-study-block";
import { NextStop } from "@zoonk/learn/session/next-stop";
import { getQueuedLesson } from "@zoonk/learn/session/queued-lesson";
import { type StoryHost } from "@zoonk/learn/session/story/story-host";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

type UpNextInput = Parameters<NonNullable<StoryHost["renderUpNext"]>>[0];

/**
 * Up next as a story's last screen, drawn at once from the queue the finished task's result
 * carried. A wait that changes hands (a new run, a lesson set aside) goes on at the session's own
 * screen, which reads the day again.
 */
export function StoryUpNext({ extra, hosted, moment, story }: UpNextInput) {
  const router = useRouter();
  const goalId = moment.goalId ?? undefined;
  const navigation = useStudyNavigation(moment.sessionId, { goalId });
  const open = useOpenDestination({ goalId });
  const next = moment.next;

  if (!next) {
    return null;
  }

  const lesson = getQueuedLesson(next.block);
  const held = next.availability?.status === "limitReached";
  const alternativePosition = getAlternativeStudyBlockPosition(moment.blocks);
  const lessonHref = getCompletionLessonHref(moment);

  const alternative =
    lesson === "ready" && !held
      ? null
      : (moment.blocks.find(
          (block) => block.position === alternativePosition && block.id !== next.block.id,
        ) ?? null);

  return (
    <NextStop
      actions={{
        readLesson: readLessonReadiness,
        refresh: () => router.replace(getSessionHref({ goalId, limit: null })),
        start: (step) => {
          if (step.position !== next.block.position && "id" in step) {
            return open(() =>
              noteAppWrite(
                openStudyBlockAction({
                  target: { blockId: step.id, kind: "block" },
                  timeZone: getLocalTimeZone(),
                }),
              ),
            );
          }

          // A written lesson opens from its own page, which starts its block as it loads.
          if (lessonHref && lesson === "ready") {
            router.push(lessonHref);
            return Promise.resolve(true);
          }

          return navigation.continueSession();
        },
        stop: navigation.stop,
      }}
      alternative={alternative}
      availability={next.availability ?? null}
      block={next.block}
      blocks={moment.blocks}
      exitHref="/today"
      extra={extra}
      generationId={null}
      goalId={moment.goalId ?? ""}
      hosted={hosted}
      lesson={lesson}
      minutesLeft={moment.minutes.left}
      notWritten={null}
      sessionBar={moment.sessionBar}
      story={story}
    />
  );
}
