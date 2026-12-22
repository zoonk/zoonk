/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
/** One goal lands in the app's own box. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { along, both, mix, out, page } from "../../../i-want-to/poster.mts";
import { COLORS, fit } from "../../../i-want-to/type.mts";
import { type Moment } from "../../../stage.mts";
import { card, pointer, stack, tap } from "./piece.mts";
import { say, shot } from "./shot.mts";

const placed = z.object({
  button: z.object({ height: z.number(), width: z.number(), x: z.number(), y: z.number() }),
  height: z.number(),
  letters: z.array(z.number()),
  line: z.object({ height: z.number(), y: z.number() }),
  width: z.number(),
});

const measured = new Map<string, z.infer<typeof placed>>();

/** Where things sit in the captured box, in the app's own pixels (`screens.mts`). */
function boxOf(now: Moment) {
  const file = fileURLToPath(now.asset("box")).replace(/png$/u, "json");
  const known = measured.get(file) ?? placed.parse(JSON.parse(readFileSync(file, "utf8")));
  measured.set(file, known);
  return known;
}

/** Typed at the speed of someone who knows what they want. */
const TYPED = { from: 0.35, to: 2.6 };

export const goal = shot("goal", 6, (now) => {
  const { beat, height, pick, width } = now;
  const piece = boxOf(now);
  const count = piece.letters.length - 1;
  const typed = Math.floor(along(beat, TYPED.from, TYPED.to) * count);
  const end = piece.letters[typed] ?? 0;

  // Close enough to read a letter at a time, then far enough to see it was the app all along.
  const back = both(along(beat, 2.9, 3.7));
  const wide = pick(1440, 960);
  const near = pick(3, 3.5);
  const zoom = mix(near, 1, back) * (1 + 0.012 * Math.max(0, beat - 3.7));
  const scale = (wide / piece.width) * zoom;
  const middle = piece.line.y + piece.line.height / 2;
  const follow = Math.max(14, end - (width * 0.76) / scale);
  const drift = mix(pick(100, 90) - follow * scale, (width - piece.width * scale) / 2, back);
  const y = mix(height * pick(0.5, 0.42) - middle * scale, pick(360, 700), back);

  const flight = both(along(beat, 4.2, 5));
  const letter = piece.line.height * scale;

  // It leaves the words by going under them, and lands on the button's corner, clear of its name.
  const from = { x: drift + (end + 1) * scale, y: y + middle * scale };

  const to = {
    x: drift + (piece.button.x + piece.button.width * 0.94) * scale,
    y: y + (piece.button.y + piece.button.height * 0.86) * scale,
  };

  const lit = beat >= TYPED.from || beat % 1 < 0.5;
  const ask = pick(say(now).ask, say(now).askTall);
  const size = fit(ask.split("\n"), pick(1440, 900), pick(170, 170));
  const rise = out(along(beat, 3.1, 3.8));
  const pressed = beat >= 5.75;

  const place = (at: Record<"height" | "width" | "x" | "y", number>, more: string) =>
    `<div style="position:absolute;left:${at.x * scale}px;top:${at.y * scale}px;width:${at.width * scale}px;height:${at.height * scale}px;${more}"></div>`;

  return {
    layers: [
      page(
        now,
        "cream",
        `<g opacity="${rise}" transform="translate(0 ${(1 - rise) * -120})">${stack(ask, {
          by: 1.02,
          size,
          x: pick(240, 90),
          y: pick(270, 400),
        })}</g>`,
      ),
      card("box", {
        image: now.asset("box"),
        over:
          (back < 1
            ? place(
                { height: piece.line.height, width: piece.width, x: 0, y: piece.line.y },
                `background:url(${now.asset("line")}) 0 0/100% 100%;clip-path:inset(0 ${2 * scale}px)`,
              )
            : "") +
          (typed < count
            ? place(
                {
                  height: piece.line.height + 8,
                  width: piece.width - end - 2,
                  x: end,
                  y: piece.line.y - 4,
                },
                "background:#fff",
              )
            : "") +
          (pressed
            ? place(
                piece.button,
                `background:${COLORS.cobalt};opacity:.55;border-radius:${10 * scale}px`,
              )
            : ""),
        radius: 14 * scale,
        width: piece.width * scale,
        x: drift,
        y: y + (pressed ? 10 : 0),
      }),
      ...(lit
        ? [
            {
              ...pointer({
                height: letter,
                press: flight,
                width: letter * 0.11,
                x: mix(from.x, to.x, flight),
                y: mix(from.y, to.y, flight),
              }),
              scale: tap(beat, 5.75),
            },
          ]
        : []),
    ],
  };
});
