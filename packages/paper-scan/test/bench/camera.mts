import { type GrayImage } from "@zoonk/paper-scan/gray-image";
import sharp from "sharp";
import { sampleAt } from "../../src/_utils/image.ts";
import { type Random } from "./random.mts";

type Size = { height: number; width: number };

/** A 1080p frame is the middle band of the picture, made smaller, as phones do. */
export const FRAME = { height: 1080, width: 1920 };
export const PHOTO = { height: 3000, width: 4000 };
export const UPRIGHT_FRAME = { height: 1920, width: 1080 };
export const UPRIGHT_PHOTO = { height: 4000, width: 3000 };

export type Faults = {
  /** Lamps on a 60 Hz line, seen as dark bands by a camera that reads line by line. */
  bands: number;
  barrel: number;
  /** Light scattered in a dirty lens, which lifts black toward gray. */
  haze: number;
  jpeg: number;
  /** Blur from the lens and focus, in output pixels. */
  lens: number;
  noise: number;
  shake: { angle: number; length: number };
  vignette: number;
};

export function planFaults(random: Random, size: Size): Faults {
  const large = size.width * size.height > 4_000_000 ? 1.6 : 1;

  return {
    bands: random.chance(0.4) ? random.between(0.03, 0.14) : 0,
    barrel: random.between(-0.05, 0.02),
    haze: random.chance(0.4) ? random.between(5, 40) : random.between(0, 5),
    jpeg: Math.round(random.between(55, 90)),
    lens: random.between(0.55, 1.25) * large,
    noise: random.between(1.5, 7),
    shake: {
      angle: random.between(0, Math.PI),
      length: random.chance(0.5) ? random.between(0, 1) * large : random.between(1, 3) * large,
    },
    vignette: random.between(0, 0.35),
  };
}

export async function photograph({
  crop = 1,
  faults,
  picture,
  random,
  size,
}: {
  /** Shows a wider scene in fewer pixels when under 1. */
  crop?: number;
  faults: Faults;
  picture: Buffer | string;
  random: Random;
  size: Size;
}): Promise<{ image: GrayImage; jpeg: Buffer }> {
  const { height, width } = size;
  const source = sharp(picture).grayscale();
  const { width: wide } = await source.metadata();
  const shrink = (wide / width) * crop;

  const { data, info } = await (shrink > 1.05 ? source.blur(0.42 * shrink) : source)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const scene = {
    data: new Uint8Array(data.buffer, data.byteOffset, data.length),
    height: info.height,
    width: info.width,
  };

  const bent = bendAndShake({ faults, height, scene, shrink, width });

  const soft = await sharp(bent, { raw: { channels: 1, height, width } })
    .blur(Math.max(faults.lens, 0.31))
    .raw()
    .toColourspace("b-w")
    .toBuffer();

  const jpeg = await sharp(expose({ faults, height, random, soft, width }), {
    raw: { channels: 1, height, width },
  })
    .jpeg({ quality: faults.jpeg })
    .toBuffer();

  const seen = await sharp(jpeg).toColourspace("b-w").raw().toBuffer();

  return {
    image: { data: new Uint8Array(seen.buffer, seen.byteOffset, seen.length), height, width },
    jpeg,
  };
}

/** Where a point of the scene, from 0 to 1, lands in the picture. */
export function toPicture({
  crop = 1,
  faults,
  point: [x, y],
  scene,
  size,
}: {
  crop?: number;
  faults: Faults;
  point: [number, number];
  scene: Size;
  size: Size;
}) {
  const { height, width } = size;
  const shrink = (scene.width / width) * crop;
  const targetX = (x - 0.5) * scene.width;
  const targetY = (y - 0.5) * scene.height;
  let px = targetX;
  let py = targetY;

  for (let i = 0; i < 6; i++) {
    const bend = 1 + faults.barrel * ((px * px + py * py) / (scene.width / 2) ** 2);
    px = targetX / bend;
    py = targetY / bend;
  }

  return { x: px / shrink + width / 2 - 0.5, y: py / shrink + height / 2 - 0.5 };
}

function bendAndShake({
  faults,
  height,
  scene,
  shrink,
  width,
}: {
  faults: Faults;
  height: number;
  scene: GrayImage;
  shrink: number;
  width: number;
}) {
  const output = Buffer.alloc(width * height);
  const steps = Math.max(1, Math.ceil(faults.shake.length * 1.5));
  const dx = Math.cos(faults.shake.angle) * faults.shake.length * shrink;
  const dy = Math.sin(faults.shake.angle) * faults.shake.length * shrink;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = (x + 0.5 - width / 2) * shrink;
      const py = (y + 0.5 - height / 2) * shrink;
      const bend = 1 + faults.barrel * ((px * px + py * py) / (scene.width / 2) ** 2);
      let sum = 0;

      for (let i = 0; i < steps; i++) {
        const along = steps === 1 ? 0 : i / (steps - 1) - 0.5;

        sum += sampleAt(
          scene,
          px * bend + scene.width / 2 - 0.5 + dx * along,
          py * bend + scene.height / 2 - 0.5 + dy * along,
        );
      }

      output[y * width + x] = sum / steps;
    }
  }

  return output;
}

function expose({
  faults,
  height,
  random,
  soft,
  width,
}: {
  faults: Faults;
  height: number;
  random: Random;
  soft: Buffer;
  width: number;
}) {
  const output = Buffer.alloc(soft.length);
  const mean = soft.reduce((sum, value) => sum + value, 0) / soft.length;
  const gain = Math.min(Math.max(115 / mean, 0.7), 1.9);
  const bandHeight = height / random.between(5, 11);
  const phase = random.between(0, 6);

  for (let y = 0; y < height; y++) {
    const band = 1 - faults.bands * (0.5 + 0.5 * Math.sin((y / bandHeight) * 2 * Math.PI + phase));

    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const away = ((x / width - 0.5) ** 2 + (y / height - 0.5) ** 2) * 2;
      const light = soft[at]! * gain * band * (1 - faults.vignette * away);
      const seen = faults.haze + light * (1 - faults.haze / 255);

      output[at] = Math.min(
        Math.max(seen + random.normal() * faults.noise * Math.sqrt(gain), 0),
        255,
      );
    }
  }

  return output;
}
