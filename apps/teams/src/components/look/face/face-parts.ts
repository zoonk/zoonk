import { CLOTHES_COLORS, type FaceLook, HAIR_COLORS, SKIN_TONES } from "./face-look";
import { HAIR } from "./hair";

/** The stickers' own line. */
export const INK = "#15130f";
/** What the drawing and its file share: the box, and what a mood moves. */
export const FACE_BOX = 120;
export const EYES = { left: 50, right: 70, top: 58.7 };
export const EYE = { height: 2.9, width: 2.7 };
export const MOOD_LINE = 3;
/** While they speak, whatever their mood: their brows and eyes still say it. */
export const OPEN_MOUTH = "M52.5 73.5Q60 71.5 67.5 73.5Q66.5 82 60 82T52.5 73.5z";
export const MOUTH = "#8f2f2c";

const PAPER = "#fffaf0";
const LINE = 3.4;
const THIN = 2.6;
const FINE = 1.9;
const FAINT = { nose: 0.7, old: 0.4 };

/** One path: filled, outlined in ink or both. */
export type FacePart = {
  path: string;
  fill?: string;
  opacity?: number;
  stroke?: string;
  width?: number;
};

function outlined(path: string, fill: string, width = LINE): FacePart {
  return { fill, path, stroke: INK, width };
}

function line(path: string, width = THIN, opacity?: number): FacePart {
  return { opacity, path, stroke: INK, width };
}

const HEAD = {
  long: "M37 52c0-16 9-25 23-25s23 9 23 25v11c0 15-10 24-23 24S37 78 37 63z",
  oval: "M36 54c0-18 9-27 24-27s24 9 24 27c0 21-11 33-24 33S36 75 36 54z",
  round: "M35 55c0-19 10-28 25-28s25 9 25 28c0 20-11 31-25 31S35 75 35 55z",
} as const;

const EARS = "M37 53c-4-2-7 1-7 5 0 5 4 8 8 7z M83 53c4-2 7 1 7 5 0 5-4 8-8 7z";
const NECK = "M50 78v16c0 6 4 10 10 10s10-4 10-10V78z";
const BODY = "M12 130c0-28 18-38 48-38s48 10 48 38z";

function getClothes({ clothes, clothesColor, skin }: FaceLook): {
  over: FacePart[];
  under: FacePart[];
} {
  const color = CLOTHES_COLORS[clothesColor];
  const body = outlined(BODY, color);
  const neck = outlined(NECK, SKIN_TONES[skin]);

  switch (clothes) {
    case "blazer":
      return {
        over: [
          outlined("M47 91l13 14 13-14 5 5-13 26H55L42 96z", PAPER),
          neck,
          outlined("M44 92l-10 5 3 8-5 4 24 21 4-8z", color),
          outlined("M76 92l10 5-3 8 5 4-24 21-4-8z", color),
        ],
        under: [body],
      };
    case "hoodie":
      return {
        over: [
          outlined("M35 104c-3-12 6-20 25-20s28 8 25 20c-6 6-15 9-25 9s-19-3-25-9z", color),
          neck,
          line("M53 107v8M67 107v8"),
        ],
        under: [body],
      };
    case "shirt":
      return {
        over: [
          neck,
          outlined("M49 89l-8 6 9 15 10-7z", PAPER),
          outlined("M71 89l8 6-9 15-10-7z", PAPER),
        ],
        under: [body],
      };
    case "turtleneck":
      return {
        over: [neck, outlined("M47 89c8 4 18 4 26 0v11c-6 6-20 6-26 0z", color)],
        under: [body],
      };
    case "vNeck":
      return {
        over: [
          outlined("M48 90l12 24 12-24z", SKIN_TONES[skin]),
          { fill: SKIN_TONES[skin], path: "M51.7 80h16.6v14H51.7z" },
          line("M50 78v13M70 78v13", LINE),
        ],
        under: [body],
      };
    case "crew":
      return { over: [neck, line("M45 93c2 11 8 16 15 16s13-5 15-16", THIN)], under: [body] };
    default:
      return { over: [neck], under: [body] };
  }
}

const BEARDS = {
  full: "M36 61c1 18 10 28 24 28s23-10 24-28c-3 4-6 6-10 5-7-4-21-4-28 0-4 1-7-1-10-5z",
  goatee: "M51 81c3-2 15-2 18 0 1 5-3 9-9 9s-10-4-9-9z",
  mustache: "M46 72c3-6 10-7 14-4 4-3 11-2 14 4-5 2-10 2-14 0-4 2-9 2-14 0z",
  short: "M36 62c2 17 11 26 24 26s22-9 24-26c-2 7-6 11-11 11-8-4-18-4-26 0-5 0-9-4-11-11z",
} as const;

/** The mouth reads on dark hair as a light line. */
const LIGHT_MOUTH_ON = new Set<FaceLook["hairColor"]>(["black", "brown", "chestnut", "darkBrown"]);
const LIGHT = "#fbeee0";

export function getMouthColor({ beard, hairColor }: FaceLook): string {
  const isOnBeard = beard === "full" || beard === "short";
  return isOnBeard && LIGHT_MOUTH_ON.has(hairColor) ? LIGHT : INK;
}

const AGE_LINES: Readonly<Record<FaceLook["age"], FacePart[]>> = {
  middle: [],
  old: [
    line("M44 66.5c2 1.7 4.5 2 7 1.3M76 66.5c-2 1.7-4.5 2-7 1.3", FINE, FAINT.old),
    line("M46.5 71c-1.3 2-1.5 4-.8 6M73.5 71c1.3 2 1.5 4 .8 6", FINE, FAINT.old),
  ],
  young: [],
};

const GLASSES = {
  round:
    "M50 50.5a8.2 8.2 0 1 0 0 16.4a8.2 8.2 0 1 0 0-16.4z M70 50.5a8.2 8.2 0 1 0 0 16.4a8.2 8.2 0 1 0 0-16.4z",
  square:
    "M43.5 51.5h13a2.5 2.5 0 0 1 2.5 2.5v8a4 4 0 0 1-4 4h-10a4 4 0 0 1-4-4v-8a2.5 2.5 0 0 1 2.5-2.5z M63.5 51.5h13a2.5 2.5 0 0 1 2.5 2.5v8a4 4 0 0 1-4 4H65a4 4 0 0 1-4-4v-8a2.5 2.5 0 0 1 2.5-2.5z",
} as const;

const SCARF = {
  back: "M27 100c-7-28-6-85 33-85s40 57 33 85c-9 9-57 9-66 0z",
  fold: "M33 86c8 13 36 17 54 1",
  front:
    "M31 60c-2-26 9-41 29-41s31 15 29 41c-1 19-12 32-29 32S32 79 31 60zm8 0c1 15 9 25 21 25s20-10 21-25c1-17-7-28-21-28S38 43 39 60z",
} as const;

/**
 * Somebody's drawing in the order it's painted, without what a mood moves: `behind` it, then the mouth
 * and the eyes, then `over` them. The brows go last, so hair and glasses never hide a mood.
 */
export function getFaceParts(look: FaceLook): { behind: FacePart[]; over: FacePart[] } {
  const hairColor = HAIR_COLORS[look.hairColor];
  const skin = SKIN_TONES[look.skin];
  const hair = HAIR[look.hair];
  const scarf = CLOTHES_COLORS[look.scarf ?? "teal"];
  const { over, under } = getClothes(look);
  const isCovered = look.hair === "scarf";

  return {
    behind: [
      isCovered && outlined(SCARF.back, scarf),
      hair.back && outlined(hair.back, hairColor),
      ...under,
      ...over,
      hair.ears && outlined(EARS, skin),
      outlined(HEAD[look.shape ?? "oval"], skin),
      ...AGE_LINES[look.age],
      look.beard && outlined(BEARDS[look.beard], hairColor),
      look.glasses && { fill: "#ffffff", opacity: 0.3, path: GLASSES[look.glasses] },
    ].filter((part) => part !== false && part !== undefined && part !== ""),
    over: [
      line("M59 65.5c-.8 1.4-.3 2.5 1.4 2.5", FINE, FAINT.nose),
      hair.front && outlined(hair.front, hairColor),
      hair.strands && line(hair.strands, FINE),
      isCovered && outlined(SCARF.front, scarf),
      isCovered && line(SCARF.fold),
      look.earrings &&
        hair.ears &&
        outlined(
          "M33 66a2.6 2.6 0 1 0 .01 0z M87 66a2.6 2.6 0 1 0 .01 0z",
          CLOTHES_COLORS.amber,
          FINE,
        ),
      look.glasses && line(GLASSES[look.glasses]),
      look.glasses && line("M42 57l-6-1.5M78 57l6-1.5"),
    ].filter((part) => part !== false && part !== undefined && part !== ""),
  };
}
