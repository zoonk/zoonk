import {
  type ActivityBaseMapId,
  getActivityBaseMap,
} from "@zoonk/core/library/activities/base-maps";
import { type BaseMapDrawing } from "./base-map-drawing";

type JsonModule = { default: unknown };

const DRAWINGS: Record<ActivityBaseMapId, () => Promise<JsonModule>> = {
  africa: () => import("./generated/africa.json"),
  americas: () => import("./generated/americas.json"),
  asia: () => import("./generated/asia.json"),
  "brazil-regions": () => import("./generated/brazil-regions.json"),
  "brazil-states": () => import("./generated/brazil-states.json"),
  europe: () => import("./generated/europe.json"),
  "europe-1914": () => import("./generated/europe-1914.json"),
  "london-1854": () => import("./generated/london-1854.json"),
  "roman-empire-117": () => import("./generated/roman-empire-117.json"),
  "usa-states": () => import("./generated/usa-states.json"),
  world: () => import("./generated/world.json"),
  "world-continents": () => import("./generated/world-continents.json"),
};

const unknownDrawing: Promise<null> = Promise.resolve(null);

const loaded = new Map<string, Promise<BaseMapDrawing | null>>();

async function loadDrawing(id: ActivityBaseMapId): Promise<BaseMapDrawing | null> {
  // The check loads with the drawing, so a page that may show a map doesn't carry it up front.
  const [json, { baseMapDrawingSchema }] = await Promise.all([
    DRAWINGS[id](),
    import("./base-map-drawing"),
  ]);

  const parsed = baseMapDrawingSchema.safeParse(json.default);
  return parsed.success ? parsed.data : null;
}

/** Returns a stable, Suspense-compatible promise; unknown IDs resolve to null. */
export function loadBaseMap(id: string): Promise<BaseMapDrawing | null> {
  const map = getActivityBaseMap(id);

  if (!map) {
    return unknownDrawing;
  }

  const cached = loaded.get(id);

  if (cached) {
    return cached;
  }

  const promise = loadDrawing(map.id);
  loaded.set(id, promise);
  // oxlint-disable-next-line zoonk/no-silent-catch -- Only clears the cache; the caller awaits the same promise and decides its failure.
  promise.catch(() => loaded.delete(id));
  return promise;
}
