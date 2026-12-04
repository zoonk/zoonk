import sharp from "sharp";

export const PHONE = { height: 844, width: 390 };

/** Body text stops reading at this blur of a phone-wide picture, while a title keeps its shape. */
const SQUINT_SIGMA = 3;

/** No phone is this tall for its width, so a taller picture is a whole page. */
const TALLEST_PHONE = 2.4;

/** A whole page keeps only what a phone shows of it first. */
export async function writeSquint(picture: string, output: string): Promise<void> {
  const { height, width } = await sharp(picture).metadata();
  const firstScreen = Math.round((width * PHONE.height) / PHONE.width);
  const image = sharp(picture);

  if (height > width * TALLEST_PHONE) {
    image.extract({ height: firstScreen, left: 0, top: 0, width });
  }

  await image
    .resize({ width: PHONE.width, withoutEnlargement: true })
    .blur(SQUINT_SIGMA)
    .toFile(output);
}
