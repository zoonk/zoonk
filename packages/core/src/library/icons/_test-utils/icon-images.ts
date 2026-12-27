import sharp from "sharp";
import { generatedProvenance } from "../../../_test-utils/generated-provenance";

/** What a model paints around a drawing on a transparent square: a pale patch and a faint shadow. */
const PATCH = `<rect x="40" y="60" width="430" height="400" fill="#F6F6F6"/><circle cx="256" cy="256" r="250" fill="#000" fill-opacity="0.04"/>`;

export function drawnIcon({
  background,
  fill = "#F4B740",
  patch = false,
}: { background?: string; fill?: string; patch?: boolean } = {}): Promise<Buffer> {
  const behind = background ? `<rect width="512" height="512" fill="${background}"/>` : "";
  const circle = `<circle cx="256" cy="256" r="160" fill="${fill}" stroke="#000" stroke-width="16"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${behind}${patch ? PATCH : ""}${circle}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function blankIcon(): Promise<Buffer> {
  return sharp({ create: { background: "rgba(0, 0, 0, 0)", channels: 4, height: 512, width: 512 } })
    .png()
    .toBuffer();
}

/** The image model's reply with `image`. */
export function drawnImage(image: Buffer) {
  return {
    data: { image: { mediaType: "image/png", uint8Array: new Uint8Array(image) } },
    prompt: "test",
    provenance: generatedProvenance({ model: "openai/gpt-image-2.5-flare", runId: "test" }),
  };
}
