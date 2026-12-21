/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { knock, pose, screen, torn, turn } from "../../../cutouts/paper.mts";
import { mouth, phone, talk, voice } from "../../../cutouts/puppets.mts";
import { print } from "../../../cutouts/words.mts";
import { plan } from "./plan.mts";
import { after, say, shot, split } from "./scene.mts";

export const call = shot("call", 12, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const answered = beat >= 2;
  const lift = answered ? pose(beat, 2, [0.5, 1.15, 0.95, 1]) : 0;
  const sheet = pick({ width: 860, x: 1000, y: 80 }, { width: 850, x: 115, y: 770 });
  const speaking = beat >= 7.5;

  return {
    camera: knock(
      beat,
      [
        [0.3, 1],
        [2.1, 0.6],
        [7.5, 0.8],
      ],
      -0.6,
    ),
    layers: [
      ...turn(now, "paper", after(plan), "right"),
      ...torn(
        now,
        {
          color: "orange",
          height: pick(1300, 1500),
          id: "back",
          rotate: pick(2, -3),
          width: pick(1100, 1400),
          x: pick(960, -160),
          y: pick(-110, 700),
        },
        { at: 0.2, from: pick([1200, 0], [0, 1300]) },
      ),
      ...phone(
        now,
        pick(
          {
            rotate: -4,
            width: answered ? 540 : 860,
            x: answered ? 240 : 980,
            y: answered ? 610 : 180,
          },
          {
            rotate: -4,
            width: answered ? 420 : 900,
            x: answered ? 40 : 90,
            y: answered ? 1440 : 830,
          },
        ),
        { lift, ring: !answered && beat % 1 < 0.7 },
        { at: 0.3 },
      ),
      ...(answered
        ? screen(
            now,
            "call",
            { ...sheet, crop: beat < 7.5 ? 0.4 : undefined, id: "sheet", rotate: 2 },
            { at: 2.1, from: pick([1000, 0], [900, 0]), loose: 0.7 },
          )
        : []),
      ...voice(
        now,
        pick(
          { height: 330, width: 760, x: 1040, y: 640 },
          { height: 300, width: 500, x: 520, y: 1430 },
        ),
        beat >= 2.4 && beat < 7.5,
      ),
      ...(speaking
        ? mouth(
            now,
            pick(
              { rotate: -6, width: 700, x: 1060, y: 590 },
              { rotate: -6, width: 470, x: 560, y: 1430 },
            ),
            talk(
              beat,
              now.lang === "en" ? [7.6, 9.1, 9.45, 9.8, 10.15] : [7.6, 9.1, 9.55, 10, 10.45],
            ),
            { at: 7.5 },
          )
        : []),
      ...print(now, split(t.call), {
        fit: pick(820, 840),
        id: "line",
        on: [0.5, 1, 1.5],
        out: { at: 8.5, to: [0, 0] },
        size: pick(166, 176),
        x: pick(92, 120),
        y: pick(90, 280),
      }),
      ...print(now, t.callToo, {
        color: "orange",
        fit: pick(800, 840),
        id: "too",
        on: [8.5, 8.75, 9, 9.5, 9.75],
        size: pick(150, 160),
        x: pick(92, 120),
        y: pick(90, 290),
      }),
    ],
  };
});
