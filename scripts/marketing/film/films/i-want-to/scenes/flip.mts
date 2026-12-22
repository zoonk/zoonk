/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, box, mix, page, words } from "../../../i-want-to/poster.mts";
import { type Color, fit } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { lines, say, shot, stretched, want } from "./shot.mts";

type Panel = { ground: Color; ink: Color; text: string };

/** One side of a split-flap board: its words across the hinge. */
function panel(now: Moment, { ground, ink: color, text }: Panel) {
  const { height, pick, width } = now;
  const rows = text ? lines(now, text) : [];
  const size = rows.length > 0 ? fit(rows, pick(1720, 900), pick(400, 330)) : 0;
  const base = pick(height * 0.5 + size * 0.26, 812);

  return (
    box({ height, width, x: 0, y: 0 }, ground) +
    want(now, color) +
    rows
      .map((row, index) => {
        const y = base + index * size * 1.52;
        return stretched(words(row, { color, size, x: pick(95, 90), y }), y, pick(1, 1.6));
      })
      .join("")
  );
}

/** The board mid-flip: the old top falls, and the new bottom lands. */
function flap(now: Moment, from: Panel, to: Panel, part: number) {
  const { height, width } = now;
  const hinge = height * now.pick(0.5, 0.44);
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
