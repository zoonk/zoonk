import sharp from "sharp";

const WIDTH = 1200;
const HEIGHT = 850;

export type Paper = {
  /** What the camera did to it. */
  camera?: "blurred" | "shadow" | "tilt";
  /** Hides this much of the paper, as a finger would. */
  covered?: { height: number; width: number; x: number; y: number };
  lines: readonly { size?: number; text: string; y: number }[];
};

function escape(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}

/** An invented certificate on a table, as a phone sees it. */
export function drawPaper({ camera, covered, lines }: Paper): Promise<Buffer> {
  const words = lines
    .map(
      ({ size = 26, text, y }) =>
        `<text x="${WIDTH / 2}" y="${y}" font-family="Georgia" font-size="${size}" text-anchor="middle" fill="#26241c">${escape(text)}</text>`,
    )
    .join("");

  const thumb = covered
    ? `<rect x="${covered.x}" y="${covered.y}" width="${covered.width}" height="${covered.height}" rx="40" fill="#c08a6b"/>`
    : "";

  const shade =
    camera === "shadow"
      ? `<defs><linearGradient id="s" x2="1" y2=".6"><stop offset=".3" stop-opacity="0"/><stop offset=".75" stop-opacity=".62"/></linearGradient></defs><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#s)"/>`
      : "";

  const turn = camera === "tilt" ? 9 : 1;

  const photo = sharp(
    Buffer.from(
      `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg"><rect width="${WIDTH}" height="${HEIGHT}" fill="#5b4636"/><g transform="rotate(${turn} ${WIDTH / 2} ${HEIGHT / 2}) translate(108 76) scale(.82)"><rect width="${WIDTH}" height="${HEIGHT}" fill="#fbf8ee"/><rect x="28" y="28" width="${WIDTH - 56}" height="${HEIGHT - 56}" fill="none" stroke="#a58d4f" stroke-width="5"/>${words}${thumb}</g>${shade}</svg>`,
    ),
  );

  return (camera === "blurred" ? photo.blur(13) : photo).jpeg({ quality: 80 }).toBuffer();
}
