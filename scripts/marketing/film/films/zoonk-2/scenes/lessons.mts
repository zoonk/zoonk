/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { COLORS, ground, knock, photo, pose, screen, torn, turn } from "../../../cutouts/paper.mts";
import { print } from "../../../cutouts/words.mts";
import { call } from "./call.mts";
import { after, say, shot, split } from "./scene.mts";

export const light = shot("light", 8, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const sun = pick({ size: 760, x: 1150, y: 40 }, { size: 900, x: 90, y: 1060 });
  const middle = { x: sun.x + sun.size / 2, y: sun.y + sun.size / 2 };
  const yes = beat >= 4;
  const step = Math.floor(beat * 6);

  /** Each ray is a row of dots, and the row is a wave. */
  const rays = Array.from({ length: 14 }, (_, ray) => {
    const angle = (ray / 14) * Math.PI * 2 + 0.2;
    const [from, to] = pick([2.9, 4.1], [3.6, 5.9]);

    // None crosses the words.
    if (angle > from && angle < to) {
      return "";
    }

    const dots = Array.from({ length: 9 }, (__, dot) => {
      const far = sun.size * 0.52 + dot * 58 + ((step * 19) % 58);
      const sway = Math.sin(dot * 0.95 + step * 0.9) * (yes ? 30 : 12);
      const x = Math.cos(angle) * far - Math.sin(angle) * sway;
      const y = Math.sin(angle) * far + Math.cos(angle) * sway;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${15 - dot * 0.9}"/>`;
    });

    return dots.join("");
  });

  return {
    camera: knock(
      beat,
      [
        [0.15, 0.8],
        [4, 2],
      ],
      1,
    ),
    layers: [
      ...turn(now, "black", after(call), "left"),
      ...(beat >= 0.5
        ? [
            {
              height: 10,
              html: `<svg width="10" height="10" style="display:block;overflow:visible" fill="${COLORS.yellow}">${rays.join("")}</svg>`,
              id: "rays",
              width: 10,
              x: middle.x,
              y: middle.y,
            },
          ]
        : []),
      ...photo(
        now,
        "sun",
        { rotate: Math.floor(beat * 4) * 2, width: sun.size, x: sun.x, y: sun.y },
        { at: 0.15 },
      ),
      ...screen(
        now,
        yes ? "light-1" : "light-0",
        {
          id: "card",
          rotate: pick(-2, 2),
          width: pick(800, 840),
          x: pick(92, 120),
          y: pick(480, 590),
        },
        { at: 1.75, from: pick([-900, 300], [0, 900]) },
      ),
      ...print(now, t.light, {
        color: "white",
        fit: pick(960, 840),
        id: "line",
        on: [0.5, 0.75, 1, 1.25, 1.5, 1.6, 1.75],
        out: { at: 4, to: [0, 0] },
        size: pick(152, 150),
        x: pick(92, 120),
        y: pick(110, 270),
      }),
      ...print(now, t.lightToo, {
        color: "yellow",
        fit: pick(900, 840),
        id: "yes",
        on: [4],
        size: pick(420, 380),
        x: pick(70, 120),
        y: pick(50, 200),
      }),
    ],
  };
});

export const note = shot("note", 8, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const sad = beat >= 4;
  const flip = pose(beat, 3.75, [1, 0.7, 0.25, 0.2, 0.65, 1]);
  const face = pick({ width: 640, x: 1180, y: 60 }, { width: 760, x: 160, y: 1030 });
  const keys = pick({ width: 1200, x: 90, y: 440 }, { width: 900, x: 90, y: 620 });
  const played = [0.5, 1, 1.5, 2, 4, 5, 5.5, 6];

  const tap = Math.max(
    0,
    ...played.map((at) => (beat >= at && beat < at + 0.4 ? pose(beat, at, [1, 0.6, 0.2, 0]) : 0)),
  );

  return {
    camera: knock(
      beat,
      [
        [0.2, 0.7],
        [4, 1.8],
      ],
      -0.9,
    ),
    layers: [
      ...(sad ? ground(now, "blue") : turn(now, "yellow", after(light), "top")),
      ...photo(
        now,
        sad ? "sad" : "laugh",
        {
          id: "face",
          rotate: (sad ? -7 : 6) + (sad ? 0 : tap * -5),
          width: face.width,
          x: face.x,
          y: face.y + (sad ? 30 : -tap * 34),
        },
        { at: 0.2, scale: [flip, 1] },
      ),
      ...screen(
        now,
        sad ? "minor" : "major",
        { ...keys, id: "keys", rotate: -2, y: keys.y + tap * 8 },
        { at: 0.4, from: [0, 900], loose: 0.5 },
      ),
      ...print(now, t.happy, {
        fit: pick(1000, 840),
        id: "line",
        on: [1],
        out: { at: 4, to: [0, 0] },
        size: pick(290, 290),
        x: pick(80, 120),
        y: pick(90, 250),
      }),
      ...print(now, t.sad, {
        color: "white",
        fit: pick(1000, 840),
        id: "too",
        on: [4, 4.5, 5],
        size: pick(172, 176),
        x: pick(88, 120),
        y: pick(70, 230),
      }),
    ],
  };
});

export const ada = shot("ada", 8, (now) => {
  const { beat, pick } = now;
  const t = say(now);
  const second = beat >= 5;
  const nod = pose(beat % 1, 0, [2.5, 1, 0]);

  return {
    camera: knock(
      beat,
      [
        [0.3, 1],
        [2.5, 0.6],
        [5, 1.5],
      ],
      0.9,
    ),
    layers: [
      ...turn(now, "orange", after(note), "right"),
      ...torn(
        now,
        {
          color: "paper",
          height: pick(1300, 1300),
          id: "back",
          rotate: pick(-3, 3),
          width: pick(1000, 1400),
          x: pick(-160, -160),
          y: pick(-110, 880),
        },
        { at: 0.2, from: pick([-1100, 0], [0, 1200]) },
      ),
      ...photo(
        now,
        "ada",
        {
          origin: "50% 100%",
          rotate: (second ? 4 : -2) + nod,
          width: pick(840, 980),
          x: pick(10, 60),
          y: pick(200, 940),
        },
        { at: 0.3 },
      ),
      ...screen(
        now,
        "sql",
        {
          crop: 0.43,
          rotate: pick(3, -4),
          width: pick(960, 860),
          x: pick(900, 105),
          y: pick(510, 640),
        },
        { at: 2.5, from: pick([1000, 200], [-900, 200]) },
      ),
      ...print(now, t.ada, {
        color: "white",
        fit: pick(950, 840),
        id: "line",
        on: [0.25, 0.5, 0.75, 1, 1.25, 1.5],
        out: { at: 5, to: [0, 0] },
        size: pick(132, 116),
        x: pick(890, 120),
        y: pick(70, 265),
      }),
      ...print(now, split(t.adaToo), {
        color: "black",
        fit: pick(950, 840),
        id: "too",
        on: [5, 5.5, 6],
        size: pick(166, 168),
        x: pick(890, 120),
        y: pick(80, 260),
      }),
    ],
  };
});
