"use client";

import { type TrackEvent } from "@zoonk/core/analytics/events";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "../../_components/question-actions";
import { Stage } from "../../_components/stage";
import { StepDots } from "../../_components/step-dots";
import { TaskActionBar } from "../../_components/task-layout";
import { toBuddyGlasses } from "../../ceremonies/use-ceremony-copy";
import { LearnLink } from "../../learn-link";
import { NextStepFailed } from "../action-failed";
import { useSessionAction } from "../use-session-action";
import { type StoryBeat, getBeatSound } from "./story-beats";
import { StoryFrame, type StoryLink } from "./story-frame";
import { type StoryHost, useStoryHost } from "./story-host";
import { BeatScreen, type StoryScreenFacts } from "./story-screens";

/** What the story hands its last screen (Up next, a lesson's own end), which draws its own frame. */
export type StoryEnd = {
  /** Whether Continue just opened it, so it may play its one beat. */
  arrives: boolean;
  /** To the story's last earned screen; null when the story has none to go back to. */
  back: (() => void) | null;
  /** The story's dots with the last one lit; null for a story of one screen. */
  dots: React.ReactNode;
};

type Position = { arrives: boolean; index: number };

function markShown(beat: StoryBeat | undefined, host: StoryHost | null) {
  if (!host || !beat || !("shownAt" in beat) || beat.shownAt) {
    return;
  }

  if (beat.kind === "milestone") {
    host.markMilestoneShown(beat.milestoneId);
  } else if (beat.kind === "certificate") {
    host.markCertificateShown(beat.code);
  }
}

function useStoryPosition({
  beats,
  hasEnd,
  live,
  onOpen,
}: {
  beats: readonly StoryBeat[];
  hasEnd: boolean;
  live: boolean;
  onOpen: (index: number) => void;
}) {
  const last = beats.length - (hasEnd ? 0 : 1);
  const [position, setPosition] = useState<Position>({ arrives: live, index: live ? 0 : last });
  const [furthest, setFurthest] = useState(position.index);

  const open = (index: number) => {
    const fresh = live && index > furthest;

    if (fresh) {
      setFurthest(index);
      onOpen(index);
    }

    setPosition({ arrives: fresh, index });
  };

  return { last, open, position };
}

const SECOND_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "outline" }),
  "max-w-full shrink-0 max-lg:px-4",
);

function useGlassesChoice({ beat, onNext }: { beat: StoryBeat | undefined; onNext: () => void }) {
  const host = useStoryHost();
  const [pending, setPending] = useState(false);

  const glasses =
    beat?.kind === "milestone" && beat.milestoneKind === "glasses"
      ? toBuddyGlasses(beat.key)
      : null;

  const wear = glasses && host?.wearGlasses ? host.wearGlasses : null;

  if (!glasses || !wear) {
    return null;
  }

  return {
    pending,
    wear: async () => {
      setPending(true);
      await wear(glasses).catch(() => false);
      setPending(false);
      onNext();
    },
  };
}

function BeatBar({
  beat,
  busy,
  canGoBack,
  failed,
  lastActions,
  lastNote,
  link: Link = LearnLink,
  onBack,
  onNext,
  secondAction,
}: {
  beat: StoryBeat;
  busy: boolean;
  canGoBack: boolean;
  failed: boolean;
  lastActions: React.ReactNode;
  lastNote: React.ReactNode;
  link?: StoryLink;
  onBack: () => void;
  onNext: () => void;
  secondAction: React.ReactNode;
}) {
  const t = useExtracted();
  const host = useStoryHost();
  const [chosen, setChosen] = useState(false);
  // A story that ends on links has no Continue to run after the choice: the links take its place.
  const leave = lastActions ? () => setChosen(true) : onNext;
  const choice = useGlassesChoice({ beat, onNext: leave });
  const glasses = chosen ? null : choice;

  return (
    <TaskActionBar note={failed ? <NextStepFailed /> : lastNote}>
      <QuestionActions>
        <QuestionBack disabled={!canGoBack} onClick={onBack} />

        {glasses && <QuestionSecondAction onClick={leave}>{t("Not now")}</QuestionSecondAction>}

        {secondAction}

        {beat.kind === "certificate" && host && (
          <Link className={SECOND_LINK_CLASS} href={host.certificatePath(beat.code)}>
            {t({ description: "Opens the certificate the learner just earned.", message: "View" })}
          </Link>
        )}

        {lastActions && !glasses ? (
          lastActions
        ) : (
          <QuestionMainAction
            action="continue"
            busy={busy || Boolean(glasses?.pending)}
            onPress={glasses ? () => void glasses.wear() : onNext}
          >
            {glasses
              ? t({
                  description:
                    "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner.",
                  message: "Wear them",
                })
              : null}
          </QuestionMainAction>
        )}
      </QuestionActions>
    </TaskActionBar>
  );
}

function useTitleFocus(index: number) {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  useEffect(() => {
    if (shown.current === index) {
      return;
    }

    shown.current = index;

    stage.current
      ?.querySelector<HTMLElement>("[data-slot=stage-title]")
      ?.focus({ preventScroll: true });
  }, [index]);

  return stage;
}

/**
 * What a finished task earned, one screen per beat in the order core sent them, then `renderEnd`'s screen (Up
 * next, or a lesson's own end) or `onDone` where the app goes somewhere else. A screen plays its
 * beat (motion, sound, haptic) once, when Continue first opens it in a `live` story: Back, a
 * screen seen again and a story read back later are still and silent, and that one opens on its
 * last screen.
 */
export function Story({
  beats,
  exitHref,
  facts,
  headerEnd,
  hosted = false,
  lastActions,
  lastNote,
  link,
  live,
  onDone,
  openingSound = true,
  renderEnd,
  secondAction,
  track,
}: {
  beats: readonly StoryBeat[];
  exitHref: string;
  facts: StoryScreenFacts;
  /** The task's own menu, at the header's end on every screen of the story. */
  headerEnd?: React.ReactNode;
  /** Inside a task's own frame, which keeps the window's height: the story draws its header there. */
  hosted?: boolean;
  /** The last screen's own actions in place of Continue, where the story ends on links. */
  lastActions?: React.ReactNode;
  /** A note over `lastActions`, such as one of them failing. */
  lastNote?: React.ReactNode;
  /** The host's own link where the story runs outside the app's frame (a lesson). */
  link?: StoryLink;
  live: boolean;
  /** The last Continue of a story with no `renderEnd`. False only for a failure to show. */
  onDone?: () => Promise<boolean>;
  /** False where the task already played Done's sound as it finished. */
  openingSound?: boolean;
  /** The story's last screen (Up next, a lesson's own end), which draws its own frame. */
  renderEnd?: (end: StoryEnd) => React.ReactNode;
  /** A screen's own second action beside Continue, such as a duel's review of its answers. */
  secondAction?: (beat: StoryBeat) => React.ReactNode;
  track: TrackEvent;
}) {
  const host = useStoryHost();
  const total = beats.length + (renderEnd ? 1 : 0);

  const report = (index: number) => {
    const beat = beats[index];

    track({
      name: "Story Screen Shown",
      properties: { length: total, position: index + 1, screen: beat?.kind ?? "next" },
    });
  };

  const { last, open, position } = useStoryPosition({
    beats,
    hasEnd: Boolean(renderEnd),
    live,
    onOpen: (index) => {
      const beat = beats[index];

      if (beat) {
        playSound(getBeatSound(beat), { silent: !host?.soundsEnabled });
      }

      report(index);
    },
  });

  const opened = useRef(false);

  const openStory = useEffectEvent(() => {
    const [first] = beats;

    if (opened.current || !live || !first) {
      return;
    }

    opened.current = true;
    report(0);

    if (openingSound) {
      playSound(getBeatSound(first), { silent: !host?.soundsEnabled });
    }
  });

  useEffect(() => {
    openStory();
  }, []);

  const done = useSessionAction({ action: onDone ?? (() => Promise.resolve(true)) });
  const { index } = position;
  const beat = beats[index];
  const stage = useTitleFocus(index);

  const go = (next: number) => {
    markShown(beats[next], host);
    open(next);
  };

  const dots = total > 1 ? <StepDots current={index} total={total} /> : null;

  if (!beat) {
    return renderEnd?.({
      arrives: position.arrives,
      back: beats.length > 0 ? () => go(beats.length - 1) : null,
      dots,
    });
  }

  return (
    <StoryFrame
      bar={
        <BeatBar
          beat={beat}
          busy={done.isPending}
          canGoBack={index > 0}
          failed={done.failed}
          key={beat.id}
          lastActions={index === last && !renderEnd ? lastActions : null}
          lastNote={index === last && !renderEnd && lastNote}
          link={link}
          onBack={() => go(index - 1)}
          onNext={() => (index < last ? go(index + 1) : done.run())}
          secondAction={secondAction?.(beat)}
        />
      }
      dots={dots}
      exitHref={exitHref}
      headerEnd={headerEnd}
      hosted={hosted}
      link={link}
    >
      <CelebrationScope play={position.arrives}>
        <Stage data-beat={beat.kind} key={beat.id} ref={stage}>
          <BeatScreen arrives={position.arrives} beat={beat} facts={facts} />
        </Stage>
      </CelebrationScope>
    </StoryFrame>
  );
}
