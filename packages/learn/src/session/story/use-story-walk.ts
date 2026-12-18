"use client";

import { type TrackEvent } from "@zoonk/core/analytics/events";
import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type StoryBeat, getBeatSound } from "./story-beats";
import { type StoryHost, useStoryHost } from "./story-host";

/** A result's own page sits before the first beat. */
export const OPENING = -1;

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
  hasOpening,
  live,
  onOpen,
}: {
  beats: readonly StoryBeat[];
  hasEnd: boolean;
  hasOpening: boolean;
  live: boolean;
  onOpen: (index: number) => void;
}) {
  const last = beats.length - (hasEnd ? 0 : 1);
  const first = live ? 0 : last;

  const [position, setPosition] = useState<Position>({
    arrives: live,
    index: hasOpening ? OPENING : first,
  });

  const [furthest, setFurthest] = useState(position.index);

  const open = (index: number) => {
    const fresh = live && index > furthest;

    if (fresh) {
      setFurthest(index);
      onOpen(index);
    }

    setPosition({ arrives: fresh, index });
  };

  // An end page that goes (its only offer turned down) leaves the story on its last beat.
  const shown = position.index > last ? { arrives: false, index: last } : position;

  return { furthest, last, open, position: shown };
}

/** A live story's first earned screen plays as the story opens, unless a result's page opens it. */
function useOpeningBeat({
  first,
  onOpen,
  play,
  silent,
  sound,
}: {
  first: StoryBeat | undefined;
  onOpen: () => void;
  play: boolean;
  silent: boolean;
  sound: boolean;
}) {
  const opened = useRef(false);

  const open = useEffectEvent(() => {
    if (opened.current || !play || !first) {
      return;
    }

    opened.current = true;
    onOpen();

    if (sound) {
      playSound(getBeatSound(first), { silent });
    }
  });

  useEffect(() => {
    open();
  }, []);
}

/**
 * Where the learner is in the story and how they move: each screen Continue first opens in a live
 * story is marked as seen, plays its sound and is reported, once.
 */
export function useStoryWalk({
  beats,
  hasEnd,
  hasOpening,
  lead,
  live,
  onOpen,
  openingSound,
  soundsEnabled,
  track,
}: {
  beats: readonly StoryBeat[];
  hasEnd: boolean;
  hasOpening: boolean;
  /** How many screens the opening page showed before the first beat. */
  lead: number;
  live: boolean;
  /** A beat's screen opening for the first time in a live story. */
  onOpen: (beat: StoryBeat) => void;
  openingSound: boolean;
  soundsEnabled?: boolean;
  track: TrackEvent;
}) {
  const host = useStoryHost();
  const silent = !(soundsEnabled ?? host?.soundsEnabled);
  const total = lead + beats.length + (hasEnd ? 1 : 0);

  // Each screen's sound is ready before Continue opens it: one that loads late is dropped.
  useEffect(() => {
    if (live) {
      preloadSounds(beats.map((beat) => getBeatSound(beat)));
    }
  }, [beats, live]);

  const open = (index: number) => {
    const beat = beats[index];

    if (beat) {
      onOpen(beat);
    }

    track({
      name: "Story Screen Shown",
      properties: {
        length: total,
        position: lead + index + 1,
        screen: beats[index]?.kind ?? "next",
      },
    });
  };

  const {
    furthest,
    last,
    open: moveTo,
    position,
  } = useStoryPosition({
    beats,
    hasEnd,
    hasOpening,
    live,
    onOpen: (index) => {
      const beat = beats[index];

      if (beat) {
        playSound(getBeatSound(beat), { silent });
      }

      open(index);
    },
  });

  useOpeningBeat({
    first: beats[0],
    onOpen: () => open(0),
    play: live && !hasOpening,
    silent,
    sound: openingSound,
  });

  const go = (next: number) => {
    markShown(beats[next], host);
    moveTo(next);
  };

  return { furthest, go, last, position, total };
}
