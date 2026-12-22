/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The thumbnail: the end of the path, under the film's title, which ends in the learner's dot. */
import { type Moment, type Picture, type Shot } from "../../stage.mts";
import { type View } from "../../start-anywhere/camera.mts";
import { drawing } from "../../start-anywhere/lens.mts";
import { CREAM, RED } from "../../start-anywhere/sky.mts";
import { atlas } from "./atlas.mts";
import { BEATS } from "./beats.mts";
import { cutOf } from "./frame.mts";
import { lensAt } from "./learner.mts";
import { STARS } from "./map.mts";
import { stops } from "./path.mts";
import { LINES } from "./words.mts";

function draw(moment: Moment): Picture {
  const { height, lang, pick, width } = moment;
  const now = { ...moment, beat: BEATS.path + 6.2 };
  const { x, y } = stops(now).at(-1) ?? STARS.first;
  const [left, top] = pick([1430, 790], [540, 1230]);
  const zoom = pick(0.0145, 0.0112);

  const view: View = {
    height,
    width,
    x: x - ((left ?? 0) - width / 2) / zoom,
    y: y - ((top ?? 0) - height / 2) / zoom,
    zoom,
  };

  const title = LINES[lang].end[cutOf(now)].split(" ").join(lang === "en" ? "\n" : " ");
  const size = pick(lang === "en" ? 226 : 180, lang === "en" ? 184 : 118);

  return {
    layers: [
      drawing(
        now,
        "map",
        atlas(now, { bare: true, before: view, lens: lensAt(now, view).lens, view }),
      ),
      {
        html: `<div style="font-weight:700;letter-spacing:-.045em;line-height:.98;white-space:pre;font-size:${size}px;color:${CREAM}">${title}<span style="display:inline-block;width:.19em;height:.19em;border-radius:50%;background:${RED};margin-left:.05em"></span></div>`,
        id: "title",
        width: 1800,
        x: pick(84, 120),
        y: pick(64, 330),
      },
    ],
  };
}

export const cover: Shot = { beats: 1, draw, name: "cover" };
