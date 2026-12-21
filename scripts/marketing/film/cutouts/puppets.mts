import { type Moment } from "../stage.mts";
/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { COLORS, type Color, type Move, image, photo, pose, put, torn } from "./paper.mts";
/** Cutouts that move in parts, the way old cut-paper animation made statues talk. */

/** A jaw that opens on every beat listed, wider the bigger the number. */
export const talk = (beat: number, on: readonly number[]) =>
  Math.max(
    0,
    ...on.map((at) =>
      beat >= at && beat < at + 0.45 ? pose(beat, at, [0.5, 1, 0.75, 0.25, 0]) : 0,
    ),
  );

const JAW =
  "27% 36.6%, 30.7% 35.2%, 35.3% 33.6%, 40.2% 34%, 45.4% 35.3%, 49.3% 37.1%, 56.5% 39.7%, 54.5% 48.2%, 46% 53.4%, 39% 52%, 31% 46.2%, 27% 41%";

const THROAT =
  "32.2% 36.4%, 33.6% 34.2%, 36% 33.3%, 40.5% 33.5%, 44.5% 34.8%, 47.4% 37%, 47.4% 40%, 45% 43%, 34% 43%, 31.8% 40%";

/** Socrates, whose jaw is a separate piece of paper. */
export function socrates(
  now: Moment,
  place: { width: number; x: number; y: number },
  jaw: number,
  move: Move,
) {
  const { beat } = now;
  const lean = move.at === undefined ? pose(beat, 4, [0, 0, -2, 3, 2]) : -3;
  const drop = jaw * 0.036 * place.width * 1.327;
  const origin = "50% 100%";
  const face = photo(now, "socrates", { ...place, origin, rotate: lean }, move);

  const [piece] = face;

  if (!piece || jaw === 0) {
    return face;
  }

  const flat = { ...piece, shadow: 0 };

  return [
    ...face,
    {
      ...flat,
      clip: `polygon(${THROAT})`,
      height: place.width * 1.327,
      html: `<div style="position:relative;height:100%;background:#0b0b0b"><i style="position:absolute;left:33.5%;top:${36.4 + jaw * 2}%;width:13%;height:6%;border-radius:50%;background:#8d8d8d"></i><i style="position:absolute;left:34.4%;top:32.6%;width:10.4%;height:2.6%;transform:rotate(5deg);border-radius:0 0 40% 40%;background:#e9e7e1"></i></div>`,
      id: "throat",
    },
    {
      ...flat,
      clip: `polygon(${JAW})`,
      id: "jaw",
      origin: "56% 40%",
      rotate: (flat.rotate ?? 0) - jaw * 4,
      y: flat.y + drop,
    },
  ];
}

const GAP =
  "0% 0%, 100% 0%, 100% 21%, 97% 22%, 81% 44%, 74% 49%, 63% 53.5%, 51% 56.5%, 39.5% 56.5%, 25.6% 53.5%, 17.5% 50.5%, 2.5% 29%, 0% 29%";

const CHIN =
  "0% 29%, 2.5% 29%, 17.5% 50.5%, 25.6% 53.5%, 39.5% 56.5%, 51% 56.5%, 63% 53.5%, 74% 49%, 81% 44%, 97% 22%, 100% 21%, 100% 100%, 0% 100%";

/** A grin cut in two along the teeth, so it can speak. */
export function mouth(
  now: Moment,
  place: { rotate?: number; width: number; x: number; y: number },
  open: number,
  move: Move,
) {
  const high = place.width * 0.552;
  const drop = open * high * 0.42;
  const top = photo(now, "mouth", { ...place, clip: `polygon(${GAP})`, id: "lips" }, move);
  const [lips] = top;

  if (!lips) {
    return [];
  }

  // Dark from the upper teeth down to wherever the lower ones have gone.
  const teeth = [
    [2.6, 28],
    [17.5, 49],
    [39.5, 55],
    [51, 55],
    [74, 48],
    [96, 22],
  ] as const;

  const upper = teeth.map(([x, y]) => `${x}% ${y / 1.5}%`);
  const lower = teeth.toReversed().map(([x, y]) => `${x}% ${(y + open * 42 + 5) / 1.5}%`);
  const inside = `polygon(${[...upper, ...lower].join(",")})`;

  return [
    {
      ...lips,
      clip: inside,
      height: high * 1.5,
      html: `<div style="height:100%;background:#0b0b0b"></div>`,
      id: "tongue",
      origin: `50% ${100 / 3}%`,
      shadow: 0,
    },
    { ...lips, clip: `polygon(${CHIN})`, id: "chin", y: lips.y + drop },
    lips,
  ];
}

const HANDSET =
  "0% 0%, 100% 0%, 100% 42%, 74% 42%, 74% 21.5%, 35% 21.5%, 34% 45.5%, 24% 45.5%, 11% 36%, 11% 24%, 0% 24%";

const CRADLE =
  "0% 15%, 9.5% 17%, 10.5% 40%, 22% 50%, 28% 47%, 34.5% 44%, 34.5% 16%, 74.5% 16%, 75.5% 44%, 80% 50%, 88% 100%, 0% 100%";

/** A telephone whose handset jumps on the ring and lifts when someone answers. */
export function phone(
  now: Moment,
  place: { rotate?: number; width: number; x: number; y: number },
  { lift, ring }: { lift: number; ring: boolean },
  move: Move,
) {
  const shake = ring ? pose(now.beat % 0.25, 0, [1, -1, 0.6]) : 0;

  const [base] = photo(
    now,
    "phone",
    {
      ...place,
      clip: `polygon(${CRADLE})`,
      id: "cradle",
      rotate: (place.rotate ?? 0) + shake * 1.5,
    },
    move,
  );

  if (!base) {
    return [];
  }

  return [
    base,
    {
      ...base,
      clip: `polygon(${HANDSET})`,
      html: `<img src="${image("phone")}">`,
      id: "handset",
      rotate: (base.rotate ?? 0) + shake * 4 - lift * 16,
      x: base.x - lift * place.width * 0.05,
      y: base.y - Math.abs(shake) * place.width * 0.03 - lift * place.width * 0.28,
    },
  ];
}

/** Michelangelo's hand. Its fingertip is at the left end of the picture. */
const TIP = "4% 71%";

/** A question mark on a torn scrap. */
export function question(
  now: Moment,
  place: { color: Color; id: string; rotate: number; width: number; x: number; y: number },
  move: Move,
) {
  const { width } = place;

  return torn(now, { ...place, height: width * 1.12 }, move).map((paper) => ({
    ...paper,
    html: `${paper.html}<div style="position:absolute;inset:0;display:grid;place-items:center;font-size:${width * 0.92}px;font-weight:800;color:${COLORS[place.color === "blue" ? "white" : "black"]}">?</div>`,
  }));
}

export const button = (
  now: Moment,
  label: string,
  place: { size: number; width: number; x: number; y: number },
  press: number,
  move?: Move,
) =>
  put(
    now,
    {
      html: `<div style="padding-bottom:26px"><div style="transform:translateY(${press * 22}px);box-shadow:0 ${26 - press * 22}px 0 #0000004d;display:flex;align-items:center;padding-left:${place.width * 0.075}px;height:${place.width * 0.19}px;border-radius:${place.width * 0.045}px;background:${COLORS.black};color:#fff;font-size:${place.size}px;font-weight:700;letter-spacing:-.045em">${label}</div></div>`,
      id: "button",
      width: place.width,
      x: place.x,
      y: place.y,
    },
    { loose: 0.5, ...move },
  ).map((layer) => ({ ...layer, shadow: 0 }));

/** Where the hand hovers and presses, by its fingertip. */
export function hand(
  now: Moment,
  tip: { x: number; y: number },
  width: number,
  rotate: number,
  move?: Move,
) {
  const high = width * 0.52;

  return photo(
    now,
    "hand",
    { origin: TIP, rotate, width, x: tip.x - width * 0.04, y: tip.y - high * 0.71 },
    move,
  );
}

/** Someone talking on the other end, as strips of paper that jump with the voice. */
export function voice(
  now: Moment,
  { height, width, x, y }: { height: number; width: number; x: number; y: number },
  on: boolean,
) {
  if (!on) {
    return [];
  }

  const count = 5;
  const step = Math.floor(now.beat * 6);

  return Array.from({ length: count }, (_, index) => {
    const loud = Math.abs(Math.sin(step * 1.7 + index * 2.3) * Math.cos(step * 0.6 + index));
    const high = Math.round(height * (0.25 + loud * 0.75));

    return torn(now, {
      color: index % 3 === 1 ? "black" : "yellow",
      height: high,
      id: `voice${index}`,
      width: (width / count) * 0.82,
      x: x + (width / count) * index,
      y: y + (height - high) / 2,
    });
  }).flat();
}
