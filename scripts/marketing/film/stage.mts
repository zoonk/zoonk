/** What a film is made of: shots counted in beats, and the layers each one shows at a moment. */

export type Lang = "en" | "pt";
export type Cut = "tall" | "wide";

export type Layer = {
  /** Which part of the layer shows, as a CSS `clip-path`. */
  clip?: string;
  /** The most its words may take across. Longer ones are set smaller, so each language fits. */
  fit?: number;
  height?: number;
  html: string;
  /** Keeps its element from one frame to the next, so a picture loads once. */
  id: string;
  opacity?: number;
  /** The point it turns and grows around, as a CSS `transform-origin`. The center by default. */
  origin?: string;
  rotate?: number;
  scale?: readonly [number, number] | number;
  /** A drop shadow's distance, in pixels: far for paper in the air, near for paper lying down. */
  shadow?: number;
  width: number;
  x: number;
  y: number;
};

export type Camera = { rotate?: number; scale?: number; x?: number; y?: number };

/** One moment of a shot. */
export type Moment = {
  /** A file in the film's assets: a capture by its name, such as `plan`, or anything by its file name. */
  asset: (name: string) => string;
  /** Beats since the shot began. */
  beat: number;
  height: number;
  lang: Lang;
  /** Chooses between the two shapes: each is staged for its own frame, never cropped. */
  pick: <Value>(wide: Value, tall: Value) => Value;
  width: number;
};

export type Picture = { camera?: Camera; layers: Layer[] };

export type Shot = { beats: number; draw: (now: Moment) => Picture; name: string };

export type Film = {
  bpm: number;
  /** A number of frames that fits the beat evenly keeps every cut exactly on it. */
  fps: number;
  /** Paper fibre over every frame. A film of flat color turns it off. */
  paper?: boolean;
  shots: Shot[];
  /** A still that isn't in the film, such as a thumbnail. */
  stills?: Shot[];
};

export const SIZES = {
  tall: { height: 1920, width: 1080 },
  wide: { height: 1080, width: 1920 },
} as const;
