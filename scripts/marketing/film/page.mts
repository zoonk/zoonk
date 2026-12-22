/* oxlint-disable no-magic-numbers -- Texture settings, set by eye. */
/** The browser page every frame is drawn on. */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Browser, type Page } from "@playwright/test";
import { type Cut, type Picture, SIZES } from "./stage.mts";

const FONTS = join(import.meta.dirname, "../../../packages/player/src/_test-utils/fonts");

const css = `
@font-face { font-family: Geist; src: url(${pathToFileURL(join(FONTS, "geist-latin.woff2")).href}); font-weight: 100 900 }
* { box-sizing: border-box; margin: 0 }
body { overflow: hidden; background: #000; font-family: Geist; -webkit-font-smoothing: antialiased }
#world, #world > div { position: absolute; left: 0; top: 0 }
#world { width: 100vw; height: 100vh; transform-origin: 50% 50% }
#world img { display: block; width: 100% }
#paper { position: absolute; inset: 0; mix-blend-mode: multiply; pointer-events: none }
`;

/** Paper fibre, drawn once and laid over every frame, so everything looks printed on one stock. */
async function paper(browser: Browser, { height, width }: { height: number; width: number }) {
  const page = await browser.newPage({ viewport: { height, width } });

  await page.setContent(`<body style="margin:0;background:#fff"><svg width="${width}" height="${height}" style="display:block">
    <filter id="f" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="5" seed="4" result="n"/>
      <feDiffuseLighting in="n" lighting-color="#fff" surfaceScale="1.15"><feDistantLight azimuth="50" elevation="62"/></feDiffuseLighting>
      <feComponentTransfer><feFuncR type="linear" slope="1.05" intercept="0.07"/><feFuncG type="linear" slope="1.05" intercept="0.07"/><feFuncB type="linear" slope="1.05" intercept="0.07"/></feComponentTransfer>
    </filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`);

  const image = await page.screenshot({ quality: 92, type: "jpeg" });
  await page.close();
  return `data:image/jpeg;base64,${image.toString("base64")}`;
}

/* oxlint-disable unicorn/consistent-function-scoping, complexity -- The function is sent to the page whole, so its helpers go inside it. */
/** Runs in the page: moves what's there, adds what's new and drops what's gone. */
function paint({
  camera: { rotate = 0, scale: zoom = 1, x: panX = 0, y: panY = 0 } = {},
  layers,
}: Picture) {
  const world = document.querySelector<HTMLElement>("#world");

  if (!world) {
    throw new Error("No world to paint on");
  }

  world.style.transform = `translate(${panX}px, ${panY}px) rotate(${rotate}deg) scale(${zoom})`;
  const kept = new Set(layers.map(({ id }) => id));

  if (kept.size !== layers.length) {
    throw new Error("Two layers share an id");
  }

  for (const node of world.querySelectorAll<HTMLElement>(":scope > div")) {
    if (!kept.has(node.dataset.id ?? "")) {
      node.remove();
    }
  }

  /** Sets words that are too long for their place smaller. */
  const fit = (words: Element | null, width?: number) => {
    if (width && words instanceof HTMLElement && words.offsetWidth > width) {
      const size = words.computedStyleMap().get("font-size");
      const pixels = size instanceof CSSUnitValue ? size.value : 0;
      words.style.fontSize = `${(pixels * width) / words.offsetWidth}px`;
    }
  };

  const find = (id: string) => {
    const known = world.querySelector<HTMLElement>(`:scope > [data-id="${id}"]`);
    const node = known ?? document.createElement("div");

    if (!known) {
      node.dataset.id = id;
      world.append(node);
    }

    return node;
  };

  const cast = (lift: number) =>
    `drop-shadow(${lift * 0.35}px ${lift}px ${lift * 0.75}px rgb(0 0 0 / 0.34))`;

  for (const [index, layer] of layers.entries()) {
    const { clip = "none", height, opacity = 1, origin = "50% 50%", rotate: turn = 0 } = layer;
    const { scale: size = 1, shadow = 0, width, x, y } = layer;
    const node = find(layer.id);

    if (node.dataset.html !== layer.html) {
      node.innerHTML = layer.html;
      node.dataset.html = layer.html;
      fit(node.firstElementChild, layer.fit);
    }

    const [across, down] = typeof size === "object" ? size : [size, size];

    Object.assign(node.style, {
      clipPath: clip,
      filter: shadow ? cast(shadow) : "none",
      height: height ? `${height}px` : "auto",
      opacity: String(opacity),
      transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${across}, ${down})`,
      transformOrigin: origin,
      width: `${width}px`,
      zIndex: String(index),
    });
  }

  return Promise.all([...document.images].map((image) => image.decode())).then(() => true);
}

export async function openStage(browser: Browser, cut: Cut, scale: number, onPaper = true) {
  const size = SIZES[cut];
  const page = await browser.newPage({ deviceScaleFactor: scale, viewport: size });
  // A page from a file may load the film's pictures from disk, which one made from a string may not.
  await page.goto(pathToFileURL(join(import.meta.dirname, "blank.html")).href);
  await page.addStyleTag({ content: css });
  const texture = onPaper ? await paper(browser, size) : null;

  await page.evaluate((source) => {
    const fibre = `<img id="paper" src="${source}" style="width:100vw;height:100vh">`;
    document.body.innerHTML = `<div id="world"></div>${source ? fibre : ""}`;
    return document.fonts.load("800 100px Geist");
  }, texture);

  return page;
}

export async function drawFrame(page: Page, picture: Picture) {
  await page.evaluate(paint, picture);
}
