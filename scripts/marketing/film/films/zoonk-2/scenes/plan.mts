/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Move, ground, knock, pose, screen, torn, turn } from "../../../cutouts/paper.mts";
import { button, hand } from "../../../cutouts/puppets.mts";
import { print } from "../../../cutouts/words.mts";
import { type Camera, type Moment } from "../../../stage.mts";
import { lastGoal } from "./opening.mts";
import { after, buttonSize, say, shot, split } from "./scene.mts";

export const press = shot("press", 4, (now) => {
  const { beat, pick } = now;

  const at = pick(
    { size: buttonSize(now), width: 1340, x: 120, y: 460 },
    { size: buttonSize(now), width: 840, x: 120, y: 1010 },
  );

  const hover = pose(
    beat,
    1.5,
    [
      0, 0.1, -0.15, 0.1, -0.1, 0.1, -0.15, 0, 0, 0, 0.1, 0.2, 0.35, 0.6, 1, 1.2, 1.3, 1.35, 1.4,
      1.4,
    ],
  );

  const tip = pick({ x: 1260, y: 530 }, { x: 900, y: 1060 });

  return {
    layers: [
      ...turn(now, "yellow", after(lastGoal), "bottom"),
      ...button(now, say(now).build, at, 0, { at: 0.15, from: [0, 700] }),
      ...hand(
        now,
        { x: tip.x, y: tip.y - 40 - hover * 90 },
        pick(1240, 1150),
        pick(-24, -70) + hover * 9,
        { at: 1, from: pick([1100, -500], [500, -1300]) },
      ),
    ],
  };
});

/** From the fourth beat, the camera jumps in on one spot of the scene. */
function closer(
  { beat, height, width }: Moment,
  camera: Camera & { rotate: number; scale: number; x: number; y: number },
  spot: readonly number[],
  zoom: number,
) {
  const near = beat < 4 ? 0 : pose(beat, 4, [0.3, 0.8, 1.06, 1]);
  const scale = camera.scale * (1 + near * zoom);
  const [x = 0, y = 0] = spot;

  return {
    rotate: camera.rotate - near * 2.4,
    scale,
    x: camera.x - (x - width / 2) * scale * near,
    y: camera.y - (y - height / 2) * scale * near,
  };
}

export const plan = shot("plan", 8, (now) => {
  const { beat, pick } = now;

  const at = pick(
    { size: buttonSize(now), width: 1340, x: 120, y: 460 },
    { size: buttonSize(now), width: 840, x: 120, y: 1010 },
  );

  const tip = pick({ x: 1260, y: 530 }, { x: 900, y: 1060 });
  const down = pose(beat, 0, [1, 1, 1, 0.7, 0.2, 0]);
  const flung: Move = { out: { at: 0.75, to: [pick(1500, 1300), pick(-300, -700)] } };
  const t = say(now);

  return {
    camera: closer(
      now,
      knock(
        beat,
        [
          [0, 2.4],
          [0.8, 0.8],
          [4, 0.6],
        ],
        0.6,
      ),
      pick([1440, 610], [540, 1500]),
      pick(0.42, 0.17),
    ),
    layers: [
      ...ground(now, "yellow"),
      ...button(now, say(now).build, at, down, { out: { at: 0.6, to: [0, 1300] } }),
      ...torn(
        now,
        {
          color: "blue",
          height: pick(1300, 2100),
          id: "burst",
          rotate: pick(-4, 3),
          width: pick(1050, 1300),
          x: pick(1010, -110),
          y: pick(-110, 640),
        },
        { at: 0.75, from: pick([1200, 0], [0, 1500]) },
      ),
      ...screen(
        now,
        "plan",
        { rotate: pick(3, -2), width: pick(780, 850), x: pick(1050, 115), y: pick(70, 760) },
        { at: 0.9, from: pick([200, 1300], [100, 1500]) },
      ),
      ...hand(
        now,
        { x: tip.x, y: tip.y + down * 22 },
        pick(1240, 1150),
        pick(-24, -70) - down * 3,
        flung,
      ),
      ...print(now, split(t.plan), {
        fit: pick(860, 840),
        id: "line",
        on: [1, 1.5, 2, 2.25],
        out: { at: 4, to: [0, 0] },
        size: pick(190, 180),
        x: pick(92, 120),
        y: pick(340, 280),
      }),
    ],
  };
});
