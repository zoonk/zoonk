import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type MindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { keepMindMapPlace, useMindMapPlace } from "@zoonk/learn/mind-maps/mind-map-resume";
import { type SavedMapTarget } from "@zoonk/learn/mind-maps/use-mind-map-saves";
import { type MomentCeremony } from "@zoonk/learn/session/moment-ceremony";
import { SessionShell } from "@zoonk/learn/session/session-shell";
import {
  type StudyBlock,
  type StudyFinishOutcome,
  type StudyMomentView,
} from "@zoonk/learn/session/session-types";
import { StudyMoment } from "@zoonk/learn/session/study-moment";
import { useSessionAction } from "@zoonk/learn/session/use-session-action";
import { useState } from "react";
import { type DeckSlide, findDeckStart } from "./mind-map-deck";
import { MindMapReader, type MindMapReaderActions } from "./mind-map-reader";
import { type MindMapReaderHrefs } from "./mind-map-reader-menu";
import { type ChapterLessons } from "./use-chapter-lessons";

export type MapReviewActions = MindMapReaderActions & {
  continueSession: () => Promise<boolean>;
  /** "left" once the learner went elsewhere while it saved: nothing is shown for it. */
  finish: () => Promise<StudyFinishOutcome | "left">;
  stop: () => Promise<boolean>;
};

export function MapReview({
  actions,
  block,
  blocks,
  buddy,
  deck,
  exitHref,
  hrefs,
  lessons,
  place,
  renderCeremony,
  saved,
}: {
  actions: MapReviewActions;
  block: Pick<StudyBlock, "id" | "status">;
  blocks: readonly StudyBlock[];
  buddy?: LearnBuddy | null;
  deck: readonly DeckSlide[];
  exitHref: string;
  hrefs: MindMapReaderHrefs;
  lessons: ChapterLessons;
  place: MindMapPlace | null;
  renderCeremony?: MomentCeremony;
  saved: readonly SavedMapTarget[];
}) {
  const [moment, setMoment] = useState<StudyMomentView | null>(null);
  const open = block.status === "active";
  const kept = useMindMapPlace({ blockId: block.id });

  const finish = useSessionAction({
    action: async () => {
      const outcome = await actions.finish();

      if (outcome === "left") {
        return true;
      }

      if (outcome.status !== "finished") {
        return false;
      }

      keepMindMapPlace({ blockId: block.id }, null);
      setMoment(outcome.moment);
      return true;
    },
  });

  if (moment) {
    return (
      <StudyMoment
        buddy={buddy}
        exitHref={exitHref}
        kind="review"
        moment={moment}
        next={blocks.find((candidate) => candidate.id === moment.nextBlockId) ?? null}
        onContinue={actions.continueSession}
        onStop={actions.stop}
        renderCeremony={renderCeremony}
      />
    );
  }

  const startPlace = place ?? (open ? kept : null);

  if (startPlace === undefined) {
    return <SessionShell exitHref={exitHref} />;
  }

  return (
    <MindMapReader
      actions={actions}
      deck={deck}
      finish={open ? { busy: finish.isPending, run: finish.run } : null}
      footerNote={finish.failed && <ChangeSaveError />}
      hrefs={hrefs}
      lessons={lessons}
      saved={saved}
      source={{ blockId: block.id, kind: "review" }}
      start={findDeckStart({ deck, place: startPlace })}
    />
  );
}
