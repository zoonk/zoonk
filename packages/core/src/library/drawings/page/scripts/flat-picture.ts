/** A picture as the few things any app can draw by itself, each with its place in pixels. */
export type Stroke = {
  cap?: string | undefined;
  dash?: number[] | undefined;
  fill?: string | undefined;
  join?: string | undefined;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
};

export type Area = { height: number; width: number; x: number; y: number };

type FlatBox = Area &
  Stroke & { corners?: number[] | undefined; kind: "box"; round?: number | undefined };

type FlatImage = Area & { gray?: true | undefined; icon: string; kind: "image" };
type FlatPath = Stroke & { kind: "path"; outline: string };

type FlatText = {
  anchor?: string | undefined;
  color: string;
  font?: string | undefined;
  halo?: { color: string; width: number } | undefined;
  kind: "text";
  size: number;
  text: string;
  underline?: true | undefined;
  weight: number;
  width: number;
  x: number;
  y: number;
};

/** What any kind of shape can have. */
export type ShapeBase = {
  clip?: (Area & { round?: number | undefined }) | undefined;
  opacity?: number | undefined;
  pivot?: { x: number; y: number } | undefined;
  turn?: number | undefined;
};

/** A shape before it gets the id that says which one it is. */
export type NewShape = ShapeBase & (FlatBox | FlatImage | FlatPath | FlatText);
export type FlatShape = NewShape & { detail?: true | undefined; id: string };

export type FlatPicture = {
  height: number;
  problems: string[];
  shapes: FlatShape[];
  spots: Record<string, Area & { round: number }>;
};

/** `part` tells apart the shapes one element is drawn with, such as its box and its words. */
export type PlacedShape = { element: Element; part: string; shape: NewShape };

/** A picture on the page while it's turned into shapes. */
export type Sheet = { box: Element; frame: DOMRect; placed: PlacedShape[]; problems: string[] };
