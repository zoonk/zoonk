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
}: {
  beats: readonly StoryBeat[];
  hasEnd: boolean;
  hasOpening: boolean;
  live: boolean;
}) {
  const last = beats.length - (hasEnd ? 0 : 1);
  const first = live ? 0 : last;

  const [position, setPosition] = useState<Position>({
    arrives: live,
    index: hasOpening ? OPENING : first,
  });

  const [furthest, setFurthest] = useState(position.index);

  const open = (index: number): boolean => {
    const fresh = live && index > furthest;

    if (fresh) {
      setFurthest(index);
    }

    setPosition({ arrives: fresh, index });
    return fresh;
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
  live,
  onOpen,
  openingSound,
  soundsEnabled,
  track,
}: {
  beats: readonly StoryBeat[];
  hasEnd: boolean;
  hasOpening: boolean;
  live: boolean;
  /** A beat's screen opening for the first time in a live story. */
  onOpen: (beat: StoryBeat) => void;
  openingSound: boolean;
  soundsEnabled?: boolean;
  track: TrackEvent;
}) {
  const host = useStoryHost();
  const silent = !(soundsEnabled ?? host?.soundsEnabled);
  // An opening page counts its own screens, and says how many when Continue leaves it.
  const [lead, setLead] = useState(hasOpening ? 1 : 0);
  const after = beats.length + (hasEnd ? 1 : 0);

  // Each screen's sound is ready before Continue opens it: one that loads late is dropped.
  useEffect(() => {
    if (live) {
      preloadSounds(beats.map((beat) => getBeatSound(beat)));
    }
  }, [beats, live]);

  const open = (index: number, before: number) => {
    const beat = beats[index];

    if (beat) {
      onOpen(beat);
    }

    track({
      name: "Story Screen Shown",
      properties: {
        length: before + after,
        position: before + index + 1,
        screen: beats[index]?.kind ?? "next",
      },
    });
  };

  const {
    furthest,
    last,
    open: moveTo,
    position,
  } = useStoryPosition({ beats, hasEnd, hasOpening, live });

  useOpeningBeat({
    first: beats[0],
    onOpen: () => open(0, lead),
    play: live && !hasOpening,
    silent,
    sound: openingSound,
  });

  const move = (next: number, before: number) => {
    const beat = beats[next];
    markShown(beat, host);

    if (!moveTo(next)) {
      return;
    }

    if (beat) {
      playSound(getBeatSound(beat), { silent });
    }

    open(next, before);
  };

  return {
    after,
    furthest,
    go: (next: number) => move(next, lead),
    last,
    lead,
    /** Leaves the opening page for the first beat, after the `shown` screens it had. */
    leaveOpening: (shown: number) => {
      setLead(shown);
      move(0, shown);
    },
    position,
    total: lead + after,
  };
}
