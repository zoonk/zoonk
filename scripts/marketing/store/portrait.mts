/* oxlint-disable no-magic-numbers -- Art direction in CSS pixels, including rotation and crop rectangles. */
import { type Parts, type Request } from "./composition.mts";
import { hero, plan } from "./parts.mts";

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
      piece("numberLine", -73, 235, 190, -16, 15) +
      piece("unitCircle", 298, spanHeight - 254, 201, 12)
    );
  }

  if (["speaking", "reply", "lesson"].includes(scene)) {
    return "";
  }

  if (scene === "earth") {
    return piece("unitCircle", -86, 200, 167, -8);
  }

  return (
    piece("geometryBoard", -114, 258, 222, -16, 25) +
    piece("balance", 312, spanHeight - 286, 218, 12, 24)
  );
}
export function portrait(req: Request, parts: Parts, spanHeight: number) {
  const { canvas } = req;
  const { caption, plus, under } = parts;
  const quiet = canvas.id === "tablet-7";
  const withoutTitle = plus ? 48 : 25;
  const introTop = spanHeight > 800 ? 161 : 133;
  const y = quiet ? withoutTitle : introTop;
  const titleTop = spanHeight > 800 ? 32 : 21;
  const sizeTitle = spanHeight > 800 ? 53 : 44;

  const intro =
    under +
    caption(25, quiet ? 15 : titleTop, 352, canvas.id === "foldable" ? 38 : sizeTitle, quiet);

  return intro + phoneContent(req, parts, spanHeight, y);
}
function phoneContent(req: Request, parts: Parts, spanHeight: number, y: number) {
  const { scene } = req;
  const { piece, buddy, plus } = parts;

  if (["plan", "examPlan", "languagePlan"].includes(scene)) {
    return plan(req, parts, spanHeight, y);
  }

  if (scene === "tutor") {
    const size = spanHeight > 800 ? 398 : 330;
    const top = y + (spanHeight - y) * 0.34;
    const width = Math.min(368, (spanHeight - top - 12) * 0.95);

    return (
      piece("moleculeBuilder", (402 - size) / 2, top - size * 0.42, size * 0.72, -9, 18) +
      buddy("kind", 201 + size * 0.01, top - size * 0.7, size * 0.66, 9) +
      piece("tutor", (402 - width) / 2, top, width)
    );
  }

  if (scene === "duel") {
    const width = Math.min((spanHeight - y - 12) * 0.445, 321);

    return (
      piece("duel", (402 - width) / 2, y, width, 0, 20, [52, 365]) +
      piece("win", (402 - width) / 2, y + width * 1.04, width, 0, 20, [158, 416])
    );
  }

  if (scene === "motion") {
    return (
      piece("triangle", 23, y + 18, 354, -3) +
      piece("curve", 13, y + (spanHeight - y) * 0.53, 377, 3)
    );
  }

  if (scene === "result") {
    const width = Math.min(350, (spanHeight - y - 55) * 0.68);
    const left = (402 - width) / 2;

    return (
      piece("result", left, y + 38, width, 0, 18, [0, 117]) +
      buddy("cheer", 205, y - 6, 134, 7) +
      piece("review", left, y + width * 0.34 + 54, width, 0, 19, [55, 388])
    );
  }

  if (["review", "feedback", "notes"].includes(scene)) {
    const main = hero(req);
    const offset = Math.min(232, (spanHeight - y) * 0.36);
    const width = Math.min(368, ((spanHeight - y - offset - 12) * 360) / main.height);

    return (
      (scene === "feedback"
        ? piece("call", 35, y + 6, 332, -3, 19, [66, 264])
        : buddy("cheer", 84, y - 19, 219, 7)) +
      piece(main.name, (402 - width) / 2, y + offset, width, 0, 22, main.cut)
    );
  }

  const item = hero(req);
  const top = y + (plus ? 25 : 0) + (scene === "intro" ? (spanHeight - y) * 0.26 : 0);
  const width = Math.min(365, ((spanHeight - top - 15) * 360) / item.height);

  const surround = phoneEdges(scene, parts, spanHeight, y);
  return surround + piece(item.name, (402 - width) / 2, top, width, 0, 21, item.cut);
}

function tabletEdges(
  scene: Request["scene"],
  { piece, buddy }: Parts,
  spanHeight: number,
  top: number,
) {
  if (scene === "lesson") {
    return (
      piece("notationPlayer", -48, 211, 245, -13) +
      piece("notationPlayer", 345, spanHeight - 237, 250, 12)
    );
  }

  if (scene === "earth") {
    return (
      piece("unitCircle", -62, 186, 214, -12) +
      piece("moleculeBuilder", 357, spanHeight - 207, 225, 9)
    );
  }

  if (["speaking", "intro", "reply"].includes(scene)) {
    return buddy("happy", 338, top - 84, 206, 8);
  }

  return (
    piece("geometryBoard", -43, top + 62, 215, -10) +
    piece("balance", 372, spanHeight - 241, 224, 10)
  );
}
export function medium(req: Request, parts: Parts, spanHeight: number) {
  const { scene, market } = req;
  const { piece, caption, under, buddy, plus } = parts;
  const heading = under + caption(28, 27, 480, 59);
  const top = plus ? 199 : 172;

  if (["plan", "examPlan", "languagePlan"].includes(scene)) {
    const id = scene === "examPlan" ? market : scene;

    const backdrop =
      scene === "languagePlan"
        ? buddy("cheer", 336, 125, 207, 9)
        : piece("geometryBoard", -75, 235, 229, -15) +
          piece("balance", 378, 422, 222, 11) +
          piece("numberLine", 322, 158, 220, 8);

    const width = (spanHeight - top - 45) * 0.63;

    return (
      heading +
      backdrop +
      piece(`goal.${id}`, (540 - width) / 2, top + 18, width, 0, 17) +
      piece(`ready.${id}`, (540 - width) / 2, top + width * 0.335 + 18, width)
    );
  }

  if (scene === "tutor") {
    return (
      heading +
      buddy("kind", 273, 82, 262, 7) +
      piece("moleculeBuilder", 24, 185, 276, -10, 20) +
      piece("tutor", 84, 337, 350)
    );
  }

  if (scene === "duel") {
    return (
      heading +
      piece("duel", 16, top, 306, -4, 19, [52, 365]) +
      piece("win", 243, spanHeight - 334, 276, 5, 21, [158, 416])
    );
  }

  if (scene === "motion") {
    return (
      heading + piece("triangle", 32, top, 344, -4) + piece("curve", 108, spanHeight - 240, 392, 4)
    );
  }

  const item = hero(req);

  if (scene === "review") {
    return (
      heading +
      buddy("kind", 257, 138, 238, 9) +
      piece("solution", 45, top + 42, 369, 0, 20, [55, 385])
    );
  }

  if (scene === "result") {
    return (
      heading +
      piece("result", 33, top, 354, 0, 20, [0, 118]) +
      buddy("cheer", 294, top - 27, 196, 7) +
      piece("review", 129, top + 141, 338, 0, 19, [55, 388])
    );
  }

  if (scene === "feedback") {
    return (
      heading +
      piece("call", 41, top, 341, -5, 21, [66, 264]) +
      piece("feedback", 149, spanHeight - 344, 326, 2, 21, [49, 352])
    );
  }

  const width = Math.min(368, ((spanHeight - top - 20) * 360) / item.height);

  const accent = tabletEdges(scene, parts, spanHeight, top);
  const left = ["speaking", "intro", "reply"].includes(scene) ? 42 : (540 - width) / 2;

  return heading + accent + piece(item.name, left, top, width, 0, 21, item.cut);
}
