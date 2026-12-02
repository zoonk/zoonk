"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { getCompletionLessonHref } from "@/lib/session/lesson-opening";
import { toStudyBlockSkip } from "@/lib/session/study-block-skip";
import { openStudyBlockAction } from "@/lib/session/study-session-actions";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import {
  getSessionHref,
  useOpenDestination,
  useStudyNavigation,
} from "@/lib/session/use-study-navigation";
import { getAlternativeStudyBlockPosition } from "@zoonk/core/sessions/alternative-study-block";
import { NextStop } from "@zoonk/learn/session/next-stop";
import { type StoryHost } from "@zoonk/learn/session/story/story-host";
import { getDateInTimeZone, getLocalTimeZone } from "@zoonk/utils/time-zone";

type UpNextInput = Parameters<NonNullable<StoryHost["renderUpNext"]>>[0];

/**
 * Up next as a story's last screen, drawn at once from the queue the finished task's result
 * carried, with the session's own menu. The story draws it only for a stop that's ready to start
 * (`SessionStory`), so it never waits here; a skip goes on at the session's screen, which reads
 * the day again.
 */
export function StoryUpNext({ extra, hosted, moment, story }: UpNextInput) {
  const router = useRouter();
  const goalId = moment.goalId ?? undefined;
  const navigation = useStudyNavigation(moment.sessionId, { goalId });
  const open = useOpenDestination({ goalId });
  const skip = useSetStudyBlockSkipped("nextStop");
  const next = moment.next;

  if (!next) {
    return null;
  }

  const held = next.availability?.status === "limitReached";
  const alternativePosition = getAlternativeStudyBlockPosition(moment.blocks);
  const lessonHref = getCompletionLessonHref(moment);

  const alternative = held
    ? (moment.blocks.find(
        (block) => block.position === alternativePosition && block.id !== next.block.id,
      ) ?? null)
    : null;

  // The result was just written, so the day it shows is the learner's today.
  const skipBlock = (block: Parameters<typeof toStudyBlockSkip>[0]) =>
    skip(
      toStudyBlockSkip(block, {
        goalId: moment.goalId ?? "",
        localDate: getDateInTimeZone({ date: new Date(), timeZone: getLocalTimeZone() }),
      }),
    );

  return (
    <NextStop
      actions={{
        refresh: () => router.replace(getSessionHref({ goalId, limit: null })),
        skip: moment.goalId ? skipBlock : undefined,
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
          if (lessonHref) {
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
      lesson="ready"
      minutesLeft={moment.minutes.left}
      notWritten={null}
      sessionBar={moment.sessionBar}
      story={story}
    />
  );
}
