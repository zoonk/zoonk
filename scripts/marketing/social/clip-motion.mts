/* oxlint-disable no-magic-numbers -- Spring constants and distances of the clip's motion. */

type Offset = { turn?: number; x?: number; y?: number };

/** A piece that springs in from an offset, then leaves the other way. */
export type Track = {
  from: Offset;
  id: string;
  leave: Offset & { at: number };
  start: number;
  turn?: number;
};

export type Beat = {
  at: number;
  /** In front of the cards instead of peeking from behind them. */
  front?: boolean;
  hop?: boolean;
  pose: "cheer" | "think" | "wow";
  size: number;
  x: number;
  y: number;
};

type Cue = { at: number; id: string };

export type Timeline = {
  finish: number;
  /** Pictures of one thing changing, each replaced by the next. */
  steps: Cue[][];
  titles: Cue[];
  tracks: Track[];
  zu: Beat[];
};

type Look = { id: string; style: Record<string, string> };

/** 0 before it starts, a little past 1 on the way, 1 at rest. */
function spring(time: number) {
  return time <= 0 ? 0 : 1 - Math.exp(-8 * time) * Math.cos(10 * time);
}

function fall(time: number) {
  return Math.min(1, Math.max(0, time / 0.4)) ** 3;
}

function latest<Cued extends { at: number }>(cues: Cued[], t: number) {
  return cues.findLast((cue) => cue.at <= t);
}

function card({ from, id, leave, start, turn = 0 }: Track, t: number): Look {
  const missing = start === 0 ? 0 : 1 - spring(t - start);
  const gone = fall(t - leave.at);
  const x = (from.x ?? 0) * missing + (leave.x ?? 0) * gone;
  const y = (from.y ?? 0) * missing + (leave.y ?? 0) * gone;

  return {
    id,
    style: {
      transform: `translate(${x}px,${y}px) rotate(${turn + (from.turn ?? 0) * missing}deg)`,
      visibility: t >= start && gone < 1 ? "visible" : "hidden",
    },
  };
}

function step(cues: Cue[], t: number): Look[] {
  const shown = latest(cues, t);
  return cues.map(({ id }) => ({ id, style: { opacity: id === shown?.id ? "1" : "0" } }));
}

function heading(cues: Cue[], t: number): Look[] {
  const shown = latest(cues, t);

  return cues.map(({ at, id }) => {
    const arrived = at === 0 ? 1 : spring(t - at);
    const opacity = at === 0 ? 1 : Math.min(1, (t - at) * 8);

    return {
      id,
      style: {
        opacity: id === shown?.id ? String(opacity) : "0",
        transform: `translateY(${26 * (1 - arrived)}px)`,
      },
    };
  });
}

function hopHeight(since: number) {
  return since < 0.9 ? Math.abs(Math.sin((since / 0.45) * Math.PI)) * 24 * (1 - since) : 0;
}

function character(beats: Beat[], t: number): Look[] {
  const beat = latest(beats, t);

  if (!beat) {
    return [];
  }

  const before = beats[beats.indexOf(beat) - 1] ?? beat;
  const moved = spring(t - beat.at);
  const mix = (from: number, to: number) => from + (to - from) * moved;
  const y = mix(before.y, beat.y) - (beat.hop ? hopHeight(t - beat.at) : 0);
  const lean = 6 + Math.sin(t * 2.2) * 2;
  const place = `translate(${mix(before.x, beat.x)}px,${y}px)`;

  return (["think", "wow", "cheer"] as const).map((pose) => ({
    id: `zu-${pose}`,
    style: {
      opacity: pose === beat.pose ? "1" : "0",
      transform: `${place} scale(${mix(before.size, beat.size)}) rotate(${lean}deg)`,
      zIndex: beat.front ? "4" : "auto",
    },
  }));
}

/** Everything the clip shows at `t`, as the styles of each part. */
export function looksAt({ steps, titles, tracks, zu }: Timeline, t: number): Look[] {
  return [
    ...tracks.map((track) => card(track, t)),
    ...steps.flatMap((cues) => step(cues, t)),
    ...heading(titles, t),
    ...character(zu, t),
  ];
}
