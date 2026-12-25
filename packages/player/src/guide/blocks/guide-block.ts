import {
  type GuideBlock,
  type GuidePartState,
  type GuideTurn,
} from "@zoonk/core/library/activities/guide/guide-contract";

export type BlockOf<TKind extends GuideBlock["kind"]> = Extract<GuideBlock, { kind: TKind }>;

/** Everything a turn can draw once it's pressed, scene by scene. */
export function laterScenes({ move }: GuideTurn): GuideBlock[][] {
  switch (move.kind) {
    case "build":
      return move.order.map(({ scene }) => scene);
    case "look":
    case "type":
      return move.after ? [move.after] : [];
    case "pick":
      return move.options.flatMap(({ scene }) => (scene ? [scene] : []));
    case "tap":
      return move.places.flatMap(({ scene }) => (scene ? [scene] : []));
    case "set":
    case "tool":
      return [];
    default:
      return move satisfies never;
  }
}

/** The parts of a drawing the learner can press now, by their ids. */
export type Tappable = {
  canTap: (id: string) => boolean;
  /** Pressed already, and right. */
  found: readonly string[];
  /** The turn is about pressing a part of the drawing. */
  isLive: boolean;
  isNudged: boolean;
  onTap: (id: string) => void;
  presses: number;
  /** The last press, when it didn't fit. */
  wrong: string | null;
};

export const NO_TAPS: Tappable = {
  canTap: () => false,
  found: [],
  isLive: false,
  isNudged: false,
  onTap: () => null,
  presses: 0,
  wrong: null,
};

export const TAPPABLE_CLASS =
  "press ring-foreground/70 cursor-pointer rounded-lg ring-[1.5px] outline-none ring-inset focus-visible:ring-ring/50 focus-visible:ring-[3px]";

/** What can be pressed swells once when nothing has been pressed for a while. */
export const NUDGE_CLASS = "animate-pop [--pop-to:1.04]";

/** What to look at, on the highlighter that lessons mark their new terms with. */
export const HIGHLIGHT_CLASS = "bg-warning/25";

export const WRONG_CLASS = "ring-destructive bg-destructive/9";

export function shownState(id: string, state: GuidePartState, taps: Tappable): GuidePartState {
  if (taps.wrong === id) {
    return "wrong";
  }

  // Found is the news, even when what was looked for is a mistake.
  const isSettled = state === "plain" || state === "wrong";
  return isSettled && taps.found.includes(id) ? "done" : state;
}
