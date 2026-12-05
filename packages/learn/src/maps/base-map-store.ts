"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { loadBaseMap } from "@zoonk/core/library/activities/base-maps/load-base-map";
import { use, useEffect } from "react";

type Loaded = BaseMapDrawing | null;

const loads = new Map<string, Promise<Loaded>>();
const settled = new Map<string, Loaded>();
const failed = new Set<string>();

/**
 * One drawing per base map, loaded once per page from its own chunk. A drawing that failed to load
 * resolves to null (the figure shows its list instead) and is asked for again the next time a
 * lesson or question set that names it opens (`preloadBaseMaps`).
 */
function readBaseMap(id: string): Promise<Loaded> {
  const current = loads.get(id);

  if (current) {
    return current;
  }

  const load = loadBaseMap(id)
    .catch(() => {
      failed.add(id);
      return null;
    })
    .then((drawing) => {
      settled.set(id, drawing);
      return drawing;
    });

  loads.set(id, load);
  return load;
}

/** Starts loading each drawing, asking again for one that failed before; resolves once all settle. */
export function preloadBaseMaps(ids: Iterable<string>): Promise<Loaded[]> {
  return Promise.all(
    [...ids].map((id) => {
      if (failed.has(id)) {
        failed.delete(id);
        loads.delete(id);
        settled.delete(id);
      }

      return readBaseMap(id);
    }),
  );
}

/** Every base map named anywhere in a lesson's, block's or mock's data: map visuals and map activities. */
export function findBaseMapIds(data: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(data)) {
    for (const item of data) {
      findBaseMapIds(item, found);
    }
  } else if (data && typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      if (key === "baseMapId" && typeof value === "string") {
        found.add(value);
      } else if (value && typeof value === "object") {
        findBaseMapIds(value, found);
      }
    }
  }

  return found;
}

/**
 * Loads the base maps a lesson, block or mock names as soon as it opens, so a screen with a map
 * draws it with the screen instead of inserting it once its chunk arrives.
 */
export function usePreloadBaseMaps(data: unknown) {
  useEffect(() => {
    void preloadBaseMaps(findBaseMapIds(data));
  }, [data]);
}

/** The drawing, suspending only while its chunk is still on its way. Null when it can't load. */
export function useBaseMap(id: string): Loaded {
  return settled.has(id) ? (settled.get(id) ?? null) : use(readBaseMap(id));
}
