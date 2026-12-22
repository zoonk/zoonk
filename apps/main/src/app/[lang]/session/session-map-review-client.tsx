"use client";

import { type MindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { type SavedMapTarget } from "@zoonk/learn/mind-maps/use-mind-map-saves";
import { type StudyBlock } from "@zoonk/learn/session/session-types";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { type LearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";
import { useMindMapActions } from "@zoonk/learner-web/lib/mind-maps/use-mind-map-actions";
import { finishStudyBlockAction } from "@zoonk/learner-web/lib/session/study-session-actions";
import { answerHere, stayingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { useContinueStudy } from "@zoonk/learner-web/lib/session/use-study-navigation";
import { MapReview } from "@zoonk/player/mind-maps/map-review";
import { type DeckSlide, type LessonMindMap } from "@zoonk/player/mind-maps/mind-map-deck";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionMapReviewClient({
  block,
  buddy,
  deck,
  goalId,
  lessons,
  place,
  saved,
  sessionId,
}: {
  block: StudyBlock;
  buddy: LearnerBuddy;
  deck: DeckSlide[];
  goalId: string;
  lessons: Record<string, LessonMindMap[]>;
  place: MindMapPlace | null;
  saved: SavedMapTarget[];
  sessionId: string;
}) {
  const continueStudy = useContinueStudy();
  const mindMaps = useMindMapActions(goalId);
  const ids = { blockId: block.id, sessionId };

  return (
    <MapReview
      actions={{
        ...mindMaps,
        continueSession: continueStudy,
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
      }}
      block={block}
      buddy={buddy}
      deck={deck}
      exitHref={SESSION_EXIT_HREF}
      hrefs={{ chapter: "/content/chapters", exit: SESSION_EXIT_HREF, lesson: "/learn" }}
      key={block.id}
      lessons={lessons}
      place={place}
      saved={saved}
    />
  );
}
