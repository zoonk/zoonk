"use client";

import { type TrackEvent } from "@zoonk/core/analytics/events";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { type ComponentProps, Suspense, useEffect, useState } from "react";
import { Stage } from "../../_components/stage";
import { StepDots } from "../../_components/step-dots";
import { useSessionAction } from "../use-session-action";
import { storyScreens } from "./load-story-screens";
import { BeatBar } from "./story-bar";
import { type StoryBeat } from "./story-beats";
import { StoryFrame, type StoryLink } from "./story-frame";
import { type BeatScreen as LoadedBeatScreen, type StoryScreenFacts } from "./story-screens";
import { OPENING, useStoryWalk } from "./use-story-walk";
import { focusTitleWhenLost, useTitleFocus } from "./use-title-focus";
import { useWeekAsk } from "./use-week-ask";

function BeatScreen({
  onDrawn,
  ...props
}: ComponentProps<typeof LoadedBeatScreen> & { onDrawn: () => void }) {
  const Screen = storyScreens.useRequiredModule().BeatScreen;

  useEffect(() => onDrawn(), [onDrawn]);

  return <Screen {...props} />;
}

/** What the story hands its last screen (Up next, a lesson's own end), which draws its own frame. */
export type StoryEnd = {
  /** Whether Continue just opened it, so it may play its one beat. */
  arrives: boolean;
  /** To the story's last earned screen; null when the story has none to go back to. */
  back: (() => void) | null;
  /** The story's dots with the last one lit; null for a story of one screen. */
  dots: React.ReactNode;
  /** For the screen's stage, whose title takes focus as the story's other screens' do. */
  stage: (stage: HTMLElement | null) => void;
};

/** What the story hands its first screen (a result's own page), which draws its own frame. */
export type StoryOpening = {
  /** How many screens follow the page, for its own dots. */
  after: number;
  /** To the first of them, saying how many screens the page itself showed; null when none follows. */
  next: ((shown: number) => void) | null;
  /** Whether Back brought the learner here, so the page opens on its last screen, still. */
  returned: boolean;
};

function choiceAnswer(beat: StoryBeat, answer: boolean | undefined, last: boolean) {
  if (!last && beat.kind === "milestone" && beat.milestoneKind === "glasses" && answer === false) {
    return;
  }

  return answer;
}

/** The next level goes on as Up next does, from the column's edge. */
function getStageAlign({ kind }: StoryBeat): "center" | "start" {
  return kind === "nextLevel" ? "start" : "center";
}

function LastDetail({ children }: { children: React.ReactNode }) {
  return (
    children && <div className="row-start-6 mt-4 w-full self-start text-start">{children}</div>
  );
}

/**
 * What a finished task earned, one screen per beat in the order core sent them, then `renderEnd`'s
 * screen (Up next, or a lesson's own end) or `onDone` where the app goes somewhere else. A result
 * with a page of its own opens the story with it (`renderOpening`). A screen plays its
 * beat (motion, sound, haptic) once, when Continue first opens it in a `live` story: Back, a
 * screen seen again and a story read back later are still and silent, and that one opens on its
 * last screen.
 */
export function Story({
  beats,
  exitHref,
  facts,
  headless = false,
  hosted = false,
  lastActions,
  lastDetail,
  lastNote,
  lastSecondAction,
  link,
  live,
  menu,
  onDone,
  openingSound = true,
  renderEnd,
  renderOpening,
  soundsEnabled,
  track,
}: {
  beats: readonly StoryBeat[];
  exitHref: string;
  facts: StoryScreenFacts;
  /** Under a header the host keeps: the story draws only its stage and its bar. */
  headless?: boolean;
  /** Inside a task's own frame, which keeps the window's height: the story draws its header there. */
  hosted?: boolean;
  /** The last screen's own actions in place of Continue, where the story ends on links. */
  lastActions?: React.ReactNode;
  lastDetail?: React.ReactNode;
  /** A note over `lastActions`, such as one of them failing. */
  lastNote?: React.ReactNode;
  lastSecondAction?: React.ReactNode;
  /** The host's own link where the story runs outside the app's frame (a lesson). */
  link?: StoryLink;
  live: boolean;
  /** A screen's own menu at the header's end, such as a duel's answers. */
  menu?: (beat: StoryBeat) => React.ReactNode;
  /** The last Continue of a story with no `renderEnd`. False only for a failure to show. */
  onDone?: () => Promise<boolean>;
  /** False where the task already played Done's sound as it finished. */
  openingSound?: boolean;
  /** The story's last screen (Up next, a lesson's own end), which draws its own frame. */
  renderEnd?: (end: StoryEnd) => React.ReactNode;
  /** The story's first screen where a result has a page of its own, which draws its own frame. */
  renderOpening?: (opening: StoryOpening) => React.ReactNode;
  soundsEnabled?: boolean;
  track: TrackEvent;
}) {
  const hasOpening = Boolean(renderOpening);
  const after = beats.length + (renderEnd ? 1 : 0);
  // An opening page counts its own screens, and says how many when Continue leaves it.
  const [lead, setLead] = useState(hasOpening ? 1 : 0);
  const [answers, setAnswers] = useState<Readonly<Record<string, boolean>>>({});
  const { ask, onOpen } = useWeekAsk({ beats, live });

  const { furthest, go, last, position, total } = useStoryWalk({
    beats,
    hasEnd: Boolean(renderEnd),
    hasOpening,
    lead,
    live,
    onOpen,
    openingSound,
    soundsEnabled,
    track,
  });

  const done = useSessionAction({ action: onDone ?? (() => Promise.resolve(true)) });
  const { index } = position;
  const beat = beats[index];
  const { onScreenDrawn, stage } = useTitleFocus(index);

  const ending =
    index === last && !renderEnd
      ? { actions: lastActions, detail: lastDetail, note: lastNote, secondAction: lastSecondAction }
      : {};

  const dots = total > 1 ? <StepDots current={lead + index} total={total} /> : null;

  if (index === OPENING) {
    return renderOpening?.({
      after,
      next:
        after > 0
          ? (shown) => {
              setLead(shown);
              go(0);
            }
          : null,
      returned: furthest > OPENING,
    });
  }

  if (!beat) {
    return renderEnd?.({
      arrives: position.arrives,
      back: beats.length > 0 || hasOpening ? () => go(beats.length - 1) : null,
      dots,
      stage: focusTitleWhenLost,
    });
  }

  return (
    <StoryFrame
      bar={
        <BeatBar
          answer={choiceAnswer(beat, answers[beat.id], index === last)}
          ask={ask}
          beat={beat}
          busy={done.isPending}
          canGoBack={index > 0 || hasOpening}
          failed={done.failed}
          key={beat.id}
          lastActions={ending.actions}
          lastNote={ending.note}
          lastSecondAction={ending.secondAction}
          link={link}
          onBack={() => go(index - 1)}
          onAnswer={(answer) => setAnswers((given) => ({ ...given, [beat.id]: answer }))}
          onNext={() => (index < last ? go(index + 1) : done.run())}
          rematch={beat.kind === "duelOutcome" ? facts.rematch : null}
        />
      }
      dots={dots}
      exitHref={exitHref}
      headerEnd={menu?.(beat)}
      headless={headless}
      hosted={hosted}
      link={link}
    >
      <CelebrationScope play={position.arrives}>
        <Stage align={getStageAlign(beat)} data-beat={beat.kind} key={beat.id} ref={stage}>
          <Suspense>
            <BeatScreen
              answer={answers[beat.id]}
              arrives={position.arrives}
              ask={ask}
              beat={beat}
              facts={facts}
              onDrawn={onScreenDrawn}
            />
          </Suspense>
          <LastDetail>{ending.detail}</LastDetail>
        </Stage>
      </CelebrationScope>
    </StoryFrame>
  );
}
