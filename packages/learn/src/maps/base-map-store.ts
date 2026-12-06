"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { loadBaseMap } from "@zoonk/core/library/activities/base-maps/load-base-map";
import { use, useEffect } from "react";
import { preloadMapVisual } from "./preload-map-visual";

type Loaded = BaseMapDrawing | null;

const loads = new Map<string, Promise<Loaded>>();
const settled = new Map<string, Loaded>();
const failed = new Set<string>();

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

/** @internal Browser tests load drawings before a lesson renders. */
export function preloadBaseMaps(ids: Iterable<string>): Promise<Loaded[]> {
  const maps = [...ids];

  if (maps.length > 0) {
    void preloadMapVisual().catch(() => null);
  }

  return Promise.all(
    maps.map((id) => {
      if (failed.has(id)) {
        failed.delete(id);
        loads.delete(id);
        settled.delete(id);
      }

      return readBaseMap(id);
    }),
  );
}

/** @internal */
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

export function usePreloadBaseMaps(data: unknown) {
  useEffect(() => {
    void preloadBaseMaps(findBaseMapIds(data));
  }, [data]);
}

export function useBaseMap(id: string): Loaded {
  return settled.has(id) ? (settled.get(id) ?? null) : use(readBaseMap(id));
}
