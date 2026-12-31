import { FACE_GROUNDS, type FaceLook } from "./face-look";
import { EXPRESSIONS, type FaceMood } from "./face-mood";
import {
  EYE,
  EYES,
  FACE_BOX,
  type FacePart,
  INK,
  MOOD_LINE,
  getFaceParts,
  getMouthColor,
} from "./face-parts";

function toPath({ fill = "none", opacity, path, stroke, width }: FacePart): string {
  const line = stroke ? ` stroke="${stroke}" stroke-width="${width}"` : "";
  const faint = opacity === undefined ? "" : ` opacity="${opacity}"`;
  return `<path d="${path}" fill="${fill}" fill-rule="evenodd"${line}${faint}/>`;
}

function toLine(path: string, stroke: string): string {
  return toPath({ path, stroke, width: MOOD_LINE });
}

/** The same drawing as `FaceDrawing`, as a file: one download shows somebody wherever they're listed. */
export function toFaceSvg({ look, mood }: { look: FaceLook; mood: FaceMood }): string {
  const { behind, over } = getFaceParts(look);
  const { brows, look: eyes, mouth } = EXPRESSIONS[mood];

  const toEye = (at: number) =>
    `<ellipse cx="${at + eyes.away}" cy="${EYES.top}" fill="${INK}" rx="${EYE.width * (eyes.wide ?? 1)}" ry="${EYE.height * eyes.open}"/>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 ${FACE_BOX} ${FACE_BOX}">`,
    `<rect fill="${FACE_GROUNDS[look.clothesColor]}" height="${FACE_BOX}" width="${FACE_BOX}"/>`,
    ...behind.map((part) => toPath(part)),
    toLine(mouth, getMouthColor(look)),
    toEye(EYES.left),
    toEye(EYES.right),
    ...over.map((part) => toPath(part)),
    ...brows.map((brow) => toLine(brow, INK)),
    "</svg>",
  ].join("");
}
