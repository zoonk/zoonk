"use client";

import { type MindMapTab, buildMindMapsHref } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { type SavedMapTarget } from "@zoonk/learn/mind-maps/use-mind-map-saves";
import { useReadAgainAfterWrites } from "@zoonk/learner-web/lib/http/use-read-again-after-writes";
import { useMindMapActions } from "@zoonk/learner-web/lib/mind-maps/use-mind-map-actions";
import { type DeckSlide, type LessonMindMap } from "@zoonk/player/mind-maps/mind-map-deck";
import { MindMapReader } from "@zoonk/player/mind-maps/mind-map-reader";
import { useRouter } from "next/navigation";
import { StudySkeleton } from "./study-skeleton";

type StudyProps = {
  deck: DeckSlide[];
  goalId: string;
  lessons: Record<string, LessonMindMap[]>;
  saved: SavedMapTarget[];
  start: number;
  view: MindMapTab;
};

function StudyVisit({ deck, goalId, lessons, saved, start, view }: StudyProps) {
  const actions = useMindMapActions(goalId);
  const waiting = useReadAgainAfterWrites(deck);

  if (waiting) {
    return <StudySkeleton />;
  }

  return (
    <MindMapReader
      actions={actions}
      deck={deck}
      hrefs={{
        chapter: "/content/chapters",
        exit: buildMindMapsHref({ page: "/mind-maps", tab: view }),
        lesson: "/learn",
      }}
      lessons={lessons}
      saved={saved}
      source={{ goalId, kind: "library", view }}
      start={start}
    />
  );
}

export function MindMapStudyClient(props: StudyProps) {
  const { bfcacheId } = useRouter();

  // The router keeps a left page alive: each tap on Study opens a fresh deck, while Back returns to
  // the map the learner was on.
  return <StudyVisit key={bfcacheId} {...props} />;
}
