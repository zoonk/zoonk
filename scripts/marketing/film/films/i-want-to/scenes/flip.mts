/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, box, mix, page, words } from "../../../i-want-to/poster.mts";
import { type Color } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { block, say, shot, want } from "./shot.mts";

/** Where the board folds on the vertical cut. */
const HINGE = 860;

type Panel = { ground: Color; ink: Color; text: string };

/** One side of a split-flap board: its words across the hinge. */
function panel(now: Moment, { ground, ink: color, text }: Panel) {
  const { height, pick, width } = now;
  // On the vertical cut the first word stands on the hinge and the second hangs under it.
  const [first, second] = text
    ? block(now, text, { most: pick(400, 460), top: 0, width: pick(1720, 900) })
    : [];

  const rows = [
    ...(first ? [{ ...first, y: pick(height * 0.5 + first.size * 0.26, HINGE - 42) }] : []),
    ...(second ? [{ ...second, y: HINGE + 84 + second.size * 0.74 }] : []),
  ];

  return (
    box({ height, width, x: 0, y: 0 }, ground) +
    want(now, color) +
    rows
      .map((row) => words(row.text, { color, size: row.size, x: pick(95, 90), y: row.y }))
      .join("")
  );
}

/** The board mid-flip: the old top falls, and the new bottom lands. */
function flap(now: Moment, from: Panel, to: Panel, part: number) {
  const { height, width } = now;
  const hinge = now.pick(height / 2, HINGE);
  const folded = part < 0.5;
  const turn = folded ? Math.cos(part * Math.PI) : Math.sin((part - 0.5) * Math.PI);
  const id = folded ? "top" : "bottom";
  const squash = `translate(0 ${hinge}) scale(1 ${turn}) translate(0 ${-hinge})`;
  const shade = folded ? 1 - turn : (1 - turn) * 0.6;

  return `<defs>
    <clipPath id="top"><rect width="${width}" height="${hinge}"/></clipPath>
    <clipPath id="bottom"><rect y="${hinge}" width="${width}" height="${height - hinge}"/></clipPath></defs>
    <g clip-path="url(#top)">${panel(now, to)}</g>
    <g clip-path="url(#bottom)">${panel(now, from)}</g>
    <g transform="${squash}"><g clip-path="url(#${id})">${panel(now, folded ? from : to)}
    <rect width="${width}" height="${height}" fill="#000" opacity="${(shade * 0.55).toFixed(3)}"/></g></g>
    <rect y="${hinge - 2}" width="${width}" height="4" fill="#000" opacity="${mix(0.5, 0.12, part)}"/>`;
}

/** Falls like a flap: slow to start, then slapping down. */
const drop = (part: number) =>
  part < 0.5 ? 0.5 * (2 * part) ** 2 : 0.5 + 0.5 * (2 * part - 1) ** 0.7;

export const flip = shot("flip", 4, (now) => {
  const { from, to } = say(now).flip;
  const dark: Panel = { ground: "ink", ink: "cream", text: "" };
  const first: Panel = { ground: "cobalt", ink: "cream", text: from };
  const second: Panel = { ground: "cream", ink: "ink", text: to };
  const turned = now.beat >= 1.9;
  const at = turned ? 1.9 : 0;
  const part = drop(along(now.beat, at, at + 0.42));

  return {
    layers: [
      page(now, "ink", turned ? flap(now, first, second, part) : flap(now, dark, first, part)),
    ],
  };
});
