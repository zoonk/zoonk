import { type Box, type Pixels, offsetOf } from "./pixels.mts";

/** In CSS pixels: the most blank space a crop keeps around what changed. */
export const MARGIN = 16;

/** In CSS pixels: blank space this wide splits columns; narrower space sits between words. */
const GUTTER = 16;

/** In CSS pixels: how far a crop's edge looks for blank space before it stops anyway. */
const REACH = 800;

/** Neighboring pixels this close count as the same color, such as a soft gradient's steps. */
const SAME_COLOR = 6;

const COLOR_CHANNELS = 3;

export function differsBy({
  first,
  left,
  levels,
  right,
  second,
}: {
  first: Pixels;
  left: number;
  levels: number;
  right: number;
  second: Pixels;
}): boolean {
  for (let channel = 0; channel < COLOR_CHANNELS; channel += 1) {
    const moved = first.data.readUInt8(left + channel) - second.data.readUInt8(right + channel);

    if (Math.abs(moved) > levels) {
      return true;
    }
  }

  return false;
}

/**
 * Whether a row (`across`) or column of the shot, from `start` to `end`, is blank space: one
 * color, apart from the steps in `skip`, such as the border of a panel the row runs across.
 */
function blankLine({
  across,
  end,
  image,
  line,
  skip,
  start,
}: {
  across: boolean;
  end: number;
  image: Pixels;
  line: number;
  skip: ReadonlySet<number>;
  start: number;
}): boolean {
  let previous: number | undefined;

  for (let step = start; step < end; step += 1) {
    const at = across ? offsetOf(image, step, line) : offsetOf(image, line, step);
    const offset = skip.has(step) ? undefined : at;

    if (
      previous !== undefined &&
      offset !== undefined &&
      differsBy({ first: image, left: offset, levels: SAME_COLOR, right: previous, second: image })
    ) {
      return false;
    }

    previous = offset ?? previous;
  }

  return true;
}

/**
 * The columns a vertical line runs down through the whole box in both shots, such as a panel's
 * border: one color from top to bottom, but not the color most such columns have, the page's.
 */
function borderColumns(box: Box, images: Pixels[]): Set<number> {
  const solid = new Map<number, string>();
  const end = box.y + box.height;

  for (let x = box.x; x < box.x + box.width; x += 1) {
    const colors = images.map((image) => {
      const top = offsetOf(image, x, box.y);

      const blank =
        blankLine({ across: false, end, image, line: x, skip: new Set(), start: box.y }) &&
        top !== undefined;

      return blank ? image.data.readUInt32BE(top) : undefined;
    });

    if (colors.every((color) => color !== undefined)) {
      solid.set(x, colors.join(","));
    }
  }

  const counts = Map.groupBy(solid.values(), (color) => color);
  const page = [...counts].toSorted((first, second) => second[1].length - first[1].length)[0]?.[0];
  return new Set([...solid].filter(([, color]) => color !== page).map(([x]) => x));
}

type Edge = "bottom" | "left" | "right" | "top";

function moveEdge(box: Box, edge: Edge, to: number): Box {
  const moved: Record<Edge, Box> = {
    bottom: { ...box, height: to - box.y },
    left: { ...box, width: box.x + box.width - to, x: to },
    right: { ...box, width: to - box.x },
    top: { ...box, height: box.y + box.height - to, y: to },
  };

  return moved[edge];
}

/**
 * Moves one edge of the box outward until it reaches blank space at least `blank` pixels deep in
 * both shots, then takes up to `margin` of that space, or half of it when more content follows,
 * so a crop never cuts a word or a row in two and its outline sits between lines.
 */
function growEdge({
  blank,
  box,
  edge,
  images,
  limit,
  scale,
}: {
  blank: number;
  box: Box;
  edge: Edge;
  images: Pixels[];
  limit: { height: number; width: number };
  scale: number;
}): Box {
  const margin = MARGIN * scale;
  const reach = REACH * scale;
  const across = edge === "top" || edge === "bottom";
  const outward = edge === "top" || edge === "left" ? -1 : 1;
  const size = across ? limit.height : limit.width;
  const skip = across ? borderColumns(box, images) : new Set<number>();

  const span = across
    ? { end: box.x + box.width, start: box.x }
    : { end: box.y + box.height, start: box.y };

  const first = {
    bottom: box.y + box.height,
    left: box.x - 1,
    right: box.x + box.width,
    top: box.y - 1,
  }[edge];

  const isBlank = (at: number) =>
    images.every((image) => blankLine({ across, image, line: at, skip, ...span }));

  let line = first;
  let run = 0;
  let hemmed = false;

  while (line >= 0 && line < size && Math.abs(line - first) < reach) {
    const blankHere = isBlank(line);

    if (!blankHere && run >= blank) {
      hemmed = true;
      break;
    }

    run = blankHere ? run + 1 : 0;
    line += outward;

    if (run >= Math.max(blank, margin)) {
      break;
    }
  }

  const nearest = line - outward * run;
  const kept = hemmed ? Math.min(Math.ceil(run / 2), margin) : Math.min(run, margin);
  const last = kept > 0 ? nearest + outward * (kept - 1) : line - outward;
  return moveEdge(box, edge, Math.max(0, Math.min(size, outward < 0 ? last : last + 1)));
}

/** Up and down to the nearest blank lines, then sideways to the nearest gutters, then up and down again. */
export function growToBlank({
  box,
  images,
  limit,
  scale,
}: {
  box: Box;
  images: Pixels[];
  limit: { height: number; width: number };
  scale: number;
}): Box {
  const grow = (grown: Box, edge: Edge) =>
    growEdge({
      blank: edge === "left" || edge === "right" ? GUTTER * scale : 1,
      box: grown,
      edge,
      images,
      limit,
      scale,
    });

  const edges: Edge[] = ["top", "bottom", "left", "right", "top", "bottom"];
  return edges.reduce((grown, edge) => grow(grown, edge), box);
}
