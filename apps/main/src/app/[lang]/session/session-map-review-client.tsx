"use client";

import { SessionCeremony } from "@/components/learn/session-ceremony";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type LearnerBuddy } from "@/lib/learn/learner-buddy";
import { useMindMapActions } from "@/lib/mind-maps/use-mind-map-actions";
import { endDayEntry } from "@/lib/session/day-entry-registry";
import { toStudyBlockSkip } from "@/lib/session/study-block-skip";
import { finishStudyBlockAction } from "@/lib/session/study-session-actions";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { useStudyNavigation } from "@/lib/session/use-study-navigation";
import { type MindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { type SavedMapTarget } from "@zoonk/learn/mind-maps/use-mind-map-saves";
import { type StudyBlock, type StudySession } from "@zoonk/learn/session/session-types";
import { MapReview } from "@zoonk/player/mind-maps/map-review";
import { type DeckSlide, type LessonMindMap } from "@zoonk/player/mind-maps/mind-map-deck";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useEffect } from "react";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionMapReviewClient({
  block,
  buddy,
  deck,
  goalId,
  lessons,
  place,
  saved,
  session,
}: {
  block: StudyBlock;
  buddy: LearnerBuddy;
  deck: DeckSlide[];
  goalId: string;
  lessons: Record<string, LessonMindMap[]>;
  place: MindMapPlace | null;
  saved: SavedMapTarget[];
  session: StudySession;
}) {
  const navigation = useStudyNavigation(session.id, { goalId });
  const mindMaps = useMindMapActions(goalId);
  const ids = { blockId: block.id, sessionId: session.id };

  useEffect(() => {
    endDayEntry();
  }, []);

  return (
    <TaskStudyBlockSkip
      block={block}
      offer={toStudyBlockSkip(block, { goalId, localDate: session.localDate })}
    >
      <MapReview
        actions={{
          ...mindMaps,
          continueSession: navigation.continueSession,
          finish: async () => {
            const answered = await answerHere(
              noteAppWrite(finishStudyBlockAction({ ...ids, timeZone: getLocalTimeZone() })),
              stayingHere(),
            );

            if (answered === "left") {
              return "left";
            }

            return answered === "failed" ? { status: "failed" } : answered.answer;
          },
          stop: navigation.stop,
        }}
        block={block}
        blocks={session.blocks}
        buddy={buddy}
        deck={deck}
        exitHref={SESSION_EXIT_HREF}
        hrefs={{ chapter: "/content/chapters", exit: SESSION_EXIT_HREF, lesson: "/learn" }}
        key={block.id}
        lessons={lessons}
        place={place}
        renderCeremony={(moments, onClose) => (
          <SessionCeremony buddy={buddy} moments={moments} onClose={onClose} />
        )}
        saved={saved}
      />
    </TaskStudyBlockSkip>
  );
}
