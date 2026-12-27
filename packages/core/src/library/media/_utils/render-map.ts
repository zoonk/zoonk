import "server-only";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import { getCanvasSize } from "@zoonk/ai/tasks/images/lesson-diagram";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import sharp from "sharp";
import { loadBundledFonts } from "../../../images/text-fonts";
import { DiagramFlawError } from "./diagram-shapes";
import { type MapFrame, createMapFrame } from "./map-frame";
import { cornerBox, drawMark, placeDirection, placeLegend } from "./map-furniture";
import { FILLS, LAND, drawGround, measureRooms, readFills, readGeography } from "./map-ground";
import { MARK_RADIUS, type MapRooms, findSpotInside, placeMapLabels } from "./map-labels";
import { boxAround } from "./map-room";
import { boxesOnRoute, drawRoute, layRoute } from "./map-routes";
import { readInsetView, readView, spellOutCountries } from "./map-view";
import {
  type Box,
  type PlacedLabel,
  assertSceneLabels,
  drawLabel,
  drawPointer,
} from "./picture-labels";

type Size = { height: number; width: number };

const PADDING = 24;
const INSET_SHARE = { height: 0.58, width: 0.44 } as const;
const LOCATOR_SIZE = 44;
/** A place smaller than this, in pixels, can't be told by its color. */
const SMALLEST_PLACE = 10;

const FRAME = { color: "#334155", width: 5 } as const;

function readMarks({
  frame,
  isInset,
  map,
  rooms,
}: {
  frame: MapFrame;
  isInset: boolean;
  map: LessonMap;
  rooms: MapRooms;
}) {
  const alone = map.marks.map(({ inInset, mark, ...point }) => ({
    at: frame.place(point),
    inInset,
    mark,
  }));

  const labeled = map.labels.flatMap(({ inInset, place }) => {
    if (place.kind === "inside") {
      const at = findSpotInside({ blocked: [], codes: place.codes, frame, rooms });
      return [{ at, inInset, mark: place.mark }];
    }

    return place.kind === "point" ? [{ at: frame.place(place), inInset, mark: place.mark }] : [];
  });

  return [...alone, ...labeled].flatMap(({ at, inInset, mark }) =>
    at && inInset === isInset ? [{ at, mark }] : [],
  );
}

/** `seen` is the codes of the places large enough to see on it. */
type Drawn = { labels: PlacedLabel[]; seen: string[]; shapes: string };

async function drawMap({
  blocked = [],
  canvas,
  frame,
  isInset,
  map,
}: {
  blocked?: readonly Box[];
  canvas: Size;
  frame: MapFrame;
  isInset: boolean;
  map: LessonMap;
}): Promise<Drawn> {
  const fills = readFills(map);
  const labels = map.labels.filter(({ inInset }) => inInset === isInset);

  const named = labels.flatMap(({ place }) =>
    place.kind === "area" || place.kind === "inside" ? [place.codes] : [],
  );

  const geography = await readGeography({
    codes: [...fills.flatMap(({ codes }) => codes), ...named.flat()],
    frame,
    named: map.labels.flatMap(({ place }) => ("codes" in place ? place.codes : [])),
    rivers: map.rivers,
  });

  const asked = map.routes.filter(({ inInset }) => inInset === isInset);

  const rooms = await measureRooms({
    canvas,
    everyCountry: map.everyCountry,
    fills,
    frame,
    geography,
    hasSeaRoute: asked.some(({ bySea }) => bySea),
    hasSurface: labels.some(({ place }) => place.kind === "surface"),
    named,
  });

  const routes = asked.map((route) => layRoute({ ashore: rooms.ashore, canvas, frame, route }));

  const marks = readMarks({ frame, isInset, map, rooms });

  const taken = [
    ...blocked,
    ...routes.flatMap((route) => boxesOnRoute(route)),
    ...marks.map(({ at }) =>
      boxAround({ at, size: { height: MARK_RADIUS * 2, width: MARK_RADIUS * 2 } }),
    ),
  ];

  const furniture = isInset ? [] : await placeFurniture({ blocked: taken, canvas, labels, rooms });

  const names = await placeMapLabels({
    blocked: [...taken, ...furniture.map(({ box }) => box)],
    canvas,
    frame,
    isInset,
    labels: labels.filter(({ place }) => place.kind !== "edge" && place.kind !== "legend"),
    rooms,
  });

  return {
    labels: [...furniture.flatMap((piece) => piece.labels), ...names],
    seen: [...geography.countries, ...geography.regions]
      .filter(({ geometry }) => frame.sizeOf(geometry) >= SMALLEST_PLACE)
      .map(({ code }) => code),
    shapes: [
      drawGround({ everyCountry: map.everyCountry, fills, frame, geography }),
      ...routes.map((route) => drawRoute({ marks: marks.map(({ at }) => at), route })),
      ...marks.map((mark) => drawMark(mark)),
      ...furniture.map(({ shapes }) => shapes),
    ].join(""),
  };
}

async function placeFurniture({
  blocked,
  canvas,
  labels,
  rooms: { covered },
}: {
  blocked: readonly Box[];
  canvas: Size;
  labels: LessonMap["labels"];
  rooms: MapRooms;
}) {
  const entries = labels.flatMap(({ place, text }) =>
    place.kind === "legend" ? [{ place, text }] : [],
  );

  const legend =
    entries.length > 0
      ? [
          await placeLegend({
            blocked,
            canvas,
            covered,
            entries,
            fillOf: (color) => (color ? FILLS[color] : LAND),
          }),
        ]
      : [];

  const directions = await Promise.all(
    labels.flatMap(({ place, text }) =>
      place.kind === "edge"
        ? [
            placeDirection({
              blocked: [...blocked, ...legend.map(({ box }) => box)],
              canvas,
              covered,
              side: place.side,
              text,
            }),
          ]
        : [],
    ),
  );

  return [...legend, ...directions];
}

function drawLocator({ frame, inset }: { frame: MapFrame; inset: MapFrame }) {
  const { height, width, x, y } = frame.boundsOf(inset.view);

  const box = boxAround({
    at: { x: x + width / 2, y: y + height / 2 },
    size: { height: Math.max(height, LOCATOR_SIZE), width: Math.max(width, LOCATOR_SIZE) },
  });

  const isInsetRight = inset.box.x > box.x;
  const from = isInsetRight ? box.x + box.width : box.x;
  const to = isInsetRight ? inset.box.x : inset.box.x + inset.box.width;

  const link = (start: number, end: number) =>
    `<line x1="${String(from)}" y1="${String(start)}" x2="${String(to)}" y2="${String(end)}" stroke="${FRAME.color}" stroke-width="3"/>`;

  return {
    box,
    shapes: `${link(box.y, inset.box.y)}${link(box.y + box.height, inset.box.y + inset.box.height)}<rect x="${String(box.x)}" y="${String(box.y)}" width="${String(box.width)}" height="${String(box.height)}" fill="none" stroke="${FRAME.color}" stroke-width="${String(FRAME.width)}"/>`,
  };
}

/** The wider map keeps to the side the inset leaves free, so the framed part is never under it. */
async function readFrames({ canvas, map }: { canvas: Size; map: LessonMap }) {
  const view = await readView(map);
  const box = { ...canvas, x: 0, y: 0 };

  const fit = {
    height: canvas.height - PADDING * 2,
    width: canvas.width - PADDING * 2,
    x: PADDING,
    y: PADDING,
  };

  if (!map.inset) {
    return { frame: createMapFrame({ box, fit, view }), inset: null };
  }

  const corner = map.inset.corner ?? "bottomRight";

  const size = {
    height: canvas.height * INSET_SHARE.height,
    width: canvas.width * INSET_SHARE.width,
  };

  const insetBox = cornerBox({ canvas, corner, size });
  const isLeft = corner.endsWith("Left");

  return {
    frame: createMapFrame({
      box,
      fit: {
        ...fit,
        width: fit.width - insetBox.width - PADDING,
        x: isLeft ? insetBox.x + insetBox.width + PADDING : PADDING,
      },
      view,
    }),
    inset: createMapFrame({ box: insetBox, view: await readInsetView(map.inset) }),
  };
}

function clipTo({ box, id, shapes }: { box: Box; id: string; shapes: string }): string {
  const rect = `<rect x="${String(box.x)}" y="${String(box.y)}" width="${String(box.width)}" height="${String(box.height)}" rx="16"`;

  return `<defs><clipPath id="${id}">${rect}/></clipPath></defs><g clip-path="url(#${id})">${shapes}</g>${rect} fill="none" stroke="${FRAME.color}" stroke-width="${String(FRAME.width)}"/>`;
}

/** Without an enlarged part everything is on the one map, where directions and legends always are. */
function keepOnMap(map: LessonMap): LessonMap {
  const isInset = ({ inInset }: { inInset: boolean }) => inInset && map.inset !== null;

  return {
    ...map,
    labels: map.labels.map((label) => ({
      ...label,
      inInset: isInset(label) && label.place.kind !== "edge" && label.place.kind !== "legend",
    })),
    marks: map.marks.map((mark) => ({ ...mark, inInset: isInset(mark) })),
    routes: map.routes.map((route) => ({ ...route, inInset: isInset(route) })),
  };
}

/** A place singled out by a color has to show it, unless its name points at it. */
function assertColorsSeen({ map, seen }: { map: LessonMap; seen: ReadonlySet<string> }) {
  const named = new Set(map.labels.flatMap(({ place }) => ("codes" in place ? place.codes : [])));

  const hidden = map.areas.find(
    ({ codes, color }) =>
      color !== null &&
      codes.length > 0 &&
      !codes.some((code) => seen.has(code) || named.has(code)),
  );

  if (hidden) {
    throw new DiagramFlawError(
      `the color on ${hidden.codes.join(", ")} can't be seen: show it closer or in an enlarged part, and if a country's code has no place of its own, use its code as a state ("FR-GF")`,
    );
  }
}

/**
 * Draws what a model chose to show from real map data, so coasts and borders are true, and finds
 * room for every name itself. Throws a `DiagramFlawError` on a map it can't draw.
 */
export async function renderMap({
  canvas,
  language,
  map: asked,
  scene,
}: {
  canvas: ImageCanvas;
  language: string;
  map: LessonMap;
  scene: ImageScene;
}): Promise<Uint8Array> {
  loadBundledFonts();
  assertSceneLabels({ labels: asked.labels, scene });

  const map = await spellOutCountries(keepOnMap(asked));

  const size = getCanvasSize(canvas);
  const { frame, inset } = await readFrames({ canvas: size, map });
  const locator = inset && drawLocator({ frame, inset });

  const [wide, close] = await Promise.all([
    drawMap({
      blocked: inset && locator ? [inset.box, locator.box] : [],
      canvas: size,
      frame,
      isInset: false,
      map,
    }),
    inset && drawMap({ canvas: size, frame: inset, isInset: true, map }),
  ]);

  assertColorsSeen({ map, seen: new Set([...wide.seen, ...(close?.seen ?? [])]) });

  const labels = [...wide.labels, ...(close?.labels ?? [])];

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size.width)}" height="${String(size.height)}">`,
    wide.shapes,
    locator?.shapes,
    inset && close && clipTo({ box: inset.box, id: "inset", shapes: close.shapes }),
    ...labels.map((label) => drawPointer(label)),
    ...labels.map((label) => drawLabel({ label, language })),
    "</svg>",
  ]
    .filter(Boolean)
    .join("");

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
