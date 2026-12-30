/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including rotation and crop rectangles. */
import { type Parts, type Request } from "./composition.mts";
import { hero, plan } from "./parts.mts";

type Screen = ReturnType<Parts["screen"]>;

function phoneEdges(
  scene: Request["scene"],
  { piece, buddy }: Parts,
  spanHeight: number,
  y: number,
) {
  if (scene === "intro") {
    return buddy("happy", 108, y - 29, 187, 4);
  }

  if (scene === "work") {
    return (
      piece("vaccine", -73, 235, 190, -16, 15) + piece("waves", 298, spanHeight - 254, 201, 12)
    );
  }

  if (["speaking", "reply", "lesson"].includes(scene)) {
    return "";
  }

  if (scene === "earth") {
    return piece("waves", -86, 200, 167, -8);
  }

  return (
    piece("perspective", -114, 258, 222, -16, 25) +
    piece("balance", 312, spanHeight - 286, 218, 12, 24)
  );
}
export function portrait(req: Request, parts: Parts, spanHeight: number) {
  const { caption, under } = parts;
  const tall = spanHeight > 800;
  const intro = under + caption(25, tall ? 32 : 21, 352, tall ? 53 : 44);
  return intro + phoneContent(req, parts, spanHeight, tall ? 161 : 133);
}
/** Under what was said or done, what the app makes of it: a call's review, or a mock's answer. */
function answered(req: Request, { piece, buddy, screen }: Parts, spanHeight: number, y: number) {
  const offset = Math.min(232, (spanHeight - y) * 0.36);
  const height = spanHeight - y - offset - 12;

  if (req.scene === "review") {
    const answer = screen("phone", "solution");
    const width = Math.min(368, height / answer.ratio);
    return buddy("cheer", 84, y - 19, 219, 7) + answer.draw((402 - width) / 2, y + offset, width);
  }

  const main = hero(req);
  const width = Math.min(368, (height * 360) / main.height);

  return (
    piece("call", 35, y + 6, 332, -3, 19, [66, 264]) +
    piece(main.name, (402 - width) / 2, y + offset, width, 0, 22, main.cut)
  );
}

/** Two moments of one story, one above the other. */
function stacked(
  [first, second]: readonly [Screen, Screen],
  room: number,
  y: number,
  widest: number,
) {
  const width = Math.min(widest, (room - 28) / (first.ratio + second.ratio));
  const left = (402 - width) / 2;

  return first.draw(left, y, width) + second.draw(left, y + width * first.ratio + 14, width);
}

function phoneContent(req: Request, parts: Parts, spanHeight: number, y: number) {
  const { scene } = req;
  const { piece, buddy, plus, screen } = parts;

  if (["plan", "examPlan", "languagePlan"].includes(scene)) {
    return plan(req, parts, spanHeight, y);
  }

  if (scene === "tutor") {
    const size = spanHeight > 800 ? 398 : 330;
    const top = y + (spanHeight - y) * 0.34;
    const width = Math.min(368, (spanHeight - top - 12) * 0.95);

    return (
      piece("molecule", (402 - size) / 2, top - size * 0.42, size * 0.72, -9, 18) +
      buddy("kind", 201 + size * 0.01, top - size * 0.7, size * 0.66, 9) +
      piece("tutor", (402 - width) / 2, top, width)
    );
  }

  if (scene === "progress") {
    return stacked([screen("stage", scene), screen("next", scene)], spanHeight - y, y, 366);
  }

  if (scene === "duel") {
    const question: Screen = {
      draw: (x, top, span) => piece("duel", x, top, span, 0, 20, [52, 365]),
      ratio: 1.014,
    };

    return stacked([question, screen("phone", "win")], spanHeight - y, y, 350);
  }

  if (scene === "motion") {
    return (
      piece("scale", 23, y + 18, 354, -3) + piece("curve", 13, y + (spanHeight - y) * 0.53, 377, 3)
    );
  }

  if (scene === "result") {
    const list = screen("phone", "review");
    const width = Math.min(350, (spanHeight - y - 66) / (0.34 + list.ratio));
    const left = (402 - width) / 2;

    return (
      piece("result", left, y + 38, width, 0, 18, [0, 117]) +
      buddy("cheer", 205, y - 6, 134, 7) +
      list.draw(left, y + width * 0.34 + 54, width)
    );
  }

  if (["review", "feedback"].includes(scene)) {
    return answered(req, parts, spanHeight, y);
  }

  const item = hero(req);
  const top = y + (plus ? 25 : 0) + (scene === "intro" ? (spanHeight - y) * 0.26 : 0);
  const width = Math.min(365, ((spanHeight - top - 15) * 360) / item.height);

  const spare = scene === "lesson" ? spanHeight - top - 15 - (width * item.height) / 360 : 0;
  const zu = spare > 80 ? buddy("cheer", 207, y - 22, spare * 1.1, 6) : "";

  const surround = phoneEdges(scene, parts, spanHeight, y);

  return surround + zu + piece(item.name, (402 - width) / 2, top + spare, width, 0, 21, item.cut);
}
