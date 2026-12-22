/* oxlint-disable no-await-in-loop -- Each page draws one picture at a time. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser } from "@playwright/test";
import { z } from "zod";
import { saveFrame } from "../still-capture.mts";
import { settleTitle } from "../store/composition.mts";
import { COVERS, type Cover } from "./covers.mts";
import { type Lang } from "./pieces.mts";
import { CAROUSEL, SCENES, type Scene, crossing } from "./scenes.mts";
import { type Canvas, FORMATS, type Kit, kit, sheet, title } from "./sheet.mts";

const SLIDE = 400;
const PARALLEL = 4;

const TITLES = {
  "16x9": { size: 43, width: 288, x: 32, y: 34 },
  "4x5": { size: 44, width: 346, x: 27, y: 27 },
} as const;

type StillFormat = keyof typeof TITLES;
export type Still = { canvas: Canvas; file: string; html: string };

const captions = z.object({ plus: z.tuple([z.string(), z.null()]) });

function address(where: string) {
  return `<div style="${where}background:white;color:#10121e;border-radius:30px;padding:8px 16px;font-weight:640;font-size:16px;letter-spacing:-.02em">zoonk.com</div>`;
}

function slide(tools: Kit, index: number, scene: Scene) {
  const { first, strip } = crossing(tools);

  const over = strip
    .map(({ name, x, ...place }) => ({ name, place: { ...place, x: x - index * SLIDE } }))
    .filter(({ place }) => place.x < SLIDE && place.x + place.width > 0)
    .map(({ name, place }) => tools.art(name, place))
    .join("");

  const last = index === CAROUSEL.length - 1 ? address("left:27px;top:450px;") : "";
  return (index === 0 ? first : "") + scene.tall(tools) + over + last;
}

export function stills({
  lang,
  only,
  source,
}: {
  lang: Lang;
  only?: readonly string[];
  source: string;
}): Still[] {
  const tools = kit(source, lang);
  const file = readFileSync(join(source, lang, "captions.json"), "utf8");
  const [disclosure] = captions.parse(JSON.parse(file)).plus;

  const draw = (scene: Scene, format: StillFormat, body: string) => {
    const plus = scene.plus ? disclosure : undefined;

    return sheet({
      body: title(scene.ground, scene.words[lang], { ...TITLES[format], plus }) + body,
      canvas: FORMATS[format],
      ground: scene.ground,
      lang,
    });
  };

  const scenes: [string, Scene][] = Object.entries(SCENES);

  const posts = scenes.flatMap(([id, scene]): Still[] => {
    const tall = (scene.loose?.(tools) ?? "") + scene.tall(tools);

    return [
      { canvas: FORMATS["4x5"], file: `${id}-4x5.png`, html: draw(scene, "4x5", tall) },
      {
        canvas: FORMATS["16x9"],
        file: `${id}-16x9.png`,
        html: draw(scene, "16x9", scene.wide(tools)),
      },
    ];
  });

  const slides = CAROUSEL.map((id, index): Still => ({
    canvas: FORMATS["4x5"],
    file: `carousel-${index + 1}-4x5.png`,
    html: draw(SCENES[id], "4x5", slide(tools, index, SCENES[id])),
  }));

  return [...posts, ...slides].filter(
    (still) => !only || only.some((id) => still.file.startsWith(`${id}-`)),
  );
}

/** The profile covers this language has. */
export function covers({ lang, source }: { lang: Lang; source: string }): Still[] {
  const tools = kit(source, lang);
  const all: [string, Cover][] = Object.entries(COVERS);

  return all.flatMap(([id, { draw, ground, pixels: size, scale, title: place, words }]) => {
    const rows = words[lang];

    if (!rows) {
      return [];
    }

    const canvas = { height: size.height / scale, scale, width: size.width / scale };
    const body = title(ground, rows, place) + draw(tools);
    return [{ canvas, file: `${id}.png`, html: sheet({ body, canvas, ground, lang }) }];
  });
}

export function pixels({ height, scale, width }: Canvas) {
  return { height: Math.round(height * scale), width: Math.round(width * scale) };
}

export async function saveStills({
  browser,
  out,
  pictures,
}: {
  browser: Browser;
  out: string;
  pictures: readonly Still[];
}) {
  const queue = pictures.values();

  async function work() {
    const page = await browser.newPage();

    for (const { canvas, file, html } of queue) {
      const size = pixels(canvas);
      await page.setViewportSize(size);
      await page.setContent(html);
      await settleTitle(page);
      await saveFrame({ file: join(out, file), image: await page.screenshot(), ...size });
    }

    await page.close();
  }

  await Promise.all(Array.from({ length: PARALLEL }, work));
}
