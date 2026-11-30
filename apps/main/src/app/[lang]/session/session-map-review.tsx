import { NotFoundPage } from "@/components/errors/not-found-page";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { readOpeningLessons } from "@/lib/mind-maps/read-opening-lessons";
import { listGoalMindMaps } from "@zoonk/core/mind-maps/list-goal-mind-maps";
import { type MindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { type StudyBlock, type StudySession } from "@zoonk/learn/session/session-types";
import { buildMapReviewDeck, findDeckStart } from "@zoonk/player/mind-maps/mind-map-deck";
import { SessionMapReviewClient } from "./session-map-review-client";

export async function MapReviewView({
  block,
  goalId,
  place,
  session,
}: {
  block: StudyBlock;
  goalId: string;
  place: MindMapPlace | null;
  session: StudySession;
}) {
  const [result, buddy] = await Promise.all([listGoalMindMaps({ goalId }), getLearnerBuddy()]);

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const deck = buildMapReviewDeck({ mindMaps: result.mindMaps, refs: block.maps ?? [] });
  const lessons = await readOpeningLessons({ deck, goalId, start: findDeckStart({ deck, place }) });

  return (
    <SessionMapReviewClient
      block={block}
      buddy={buddy}
      deck={deck}
      goalId={goalId}
      lessons={lessons}
      place={place}
      saved={result.mindMaps.saved.map(({ kind, targetId }) => ({ kind, targetId }))}
      session={session}
    />
  );
}
