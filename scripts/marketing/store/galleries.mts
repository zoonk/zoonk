/* oxlint-disable no-magic-numbers -- Store canvas dimensions, crop coordinates and gesture timings. */
/* oxlint-disable no-await-in-loop -- Each page runs one capture or interaction at a time. */
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Browser } from "@playwright/test";
import {
  STORE_MARKETS,
  type StoreFrame,
  type StoreMarket,
} from "../../../apps/main/src/lib/public/store-frames.ts";
import { saveFrame } from "../still-capture.mts";
import { type Canvas, type Request, render } from "./composition.mts";
import { STORE_FRAMES, type StoreListing, listingFrames } from "./frames.mts";

const devices = {
  apple: ["iphone", "ipad", "duo"],
  play: ["phone", "tablet-7", "tablet-10", "foldable", "desktop"],
} as const;

type Store = keyof typeof devices;

const dimensions: Record<string, readonly [number, number]> = {
  desktop: [2560, 1440],
  duo: [2007, 2853],
  feature: [1024, 500],
  header: [3840, 1646],
  immersive: [1440, 1440],
  ipad: [2064, 2752],
  iphone: [1206, 2622],
  phone: [1440, 2560],
  search: [3840, 2560],
  "tablet-10": [2560, 1440],
  "tablet-7": [1440, 2560],
};

function canvas(id: string, scene: Request["scene"]): Canvas {
  const square = ["tutor", "speaking", "duel", "result", "review", "feedback"].includes(scene)
    ? [1920, 1920]
    : [2048, 1536];

  const fold = [
    "plan",
    "languagePlan",
    "examPlan",
    "reply",
    "intro",
    "exam",
    "work",
    "mock",
    "retry",
  ].includes(scene)
    ? [1440, 2304]
    : square;

  const size = id === "foldable" ? fold : dimensions[id];

  if (!size?.[0] || !size[1]) {
    throw new Error(`Unknown gallery ${id}`);
  }

  return { height: size[1], id, width: size[0] };
}

const listings: StoreListing[] = [
  "default",
  "exam-prep",
  "language-learning",
  "conversation-practice",
  "mock-exams",
];
export type Job = Request & { store: Store; listing: StoreListing; file: string };
function name(index: number, scene: string) {
  return `${String(index + 1).padStart(2, "0")}-${scene}.png`;
}

function album(store: Store, market: StoreMarket, listing: StoreListing, source: string): Job[] {
  const path = join(store, market, listing);
  const common = { listing, market, source, store };
  const shots = listingFrames(listing, store);

  const images = devices[store].flatMap((id) =>
    shots.map((scene, index) => ({
      ...common,
      canvas: canvas(id, scene),
      file: join(path, id, name(index, scene)),
      scene,
    })),
  );

  const art = (scene: "header" | "search" | "feature"): Job => ({
    ...common,
    canvas: canvas(scene, scene),
    file: join(path, `${scene}.png`),
    scene,
  });

  if (store === "apple") {
    return listing === "default" ? [...images, art("header"), art("search")] : images;
  }

  const feature = art("feature");

  if (listing !== "default") {
    feature.featureTitle = STORE_FRAMES[listing][0];
  }

  const square: StoreFrame[] = ["plan", "lesson", "tutor", "speaking", "notes"];

  const carousel: Job[] =
    listing === "default"
      ? square.map((scene, index) => ({
          ...common,
          canvas: canvas("immersive", scene),
          file: join(path, "immersive", name(index, scene)),
          scene,
        }))
      : [];

  return [...images, feature, ...carousel];
}
export function galleries(source: string) {
  return (["apple", "play"] as const).flatMap((store) =>
    STORE_MARKETS[store].flatMap((market) =>
      listings.flatMap((listing) => album(store, market, listing, source)),
    ),
  );
}
function key({ scene, canvas: format, market, featureTitle }: Job) {
  return [market, format.id, scene, featureTitle].join("_");
}
export async function saveGalleries({
  browser,
  jobs,
  out,
}: {
  browser: Browser;
  jobs: Job[];
  out: string;
}) {
  const grouped = Map.groupBy(jobs, key);
  const unique = grouped.values();

  async function work() {
    const page = await browser.newPage();

    try {
      for (const group of unique) {
        const [first, ...rest] = group;

        if (!first) {
          throw new Error("Empty picture group");
        }

        const image = await render(page, first);
        const path = join(out, first.file);

        await saveFrame({
          file: path,
          height: first.canvas.height,
          image,
          width: first.canvas.width,
        });

        for (const target of rest) {
          const destination = join(out, target.file);
          await mkdir(dirname(destination), { recursive: true });
          await copyFile(path, destination);
        }
      }
    } finally {
      await page.close();
    }
  }

  await Promise.all([work(), work(), work()]);
  return grouped.size;
}
