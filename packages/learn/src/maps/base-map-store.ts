"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { loadBaseMap } from "@zoonk/core/library/activities/base-maps/load-base-map";
import { use, useEffect, useReducer } from "react";
import { preloadMapVisual } from "./preload-map-visual";

type Loaded = BaseMapDrawing | null;

const loads = new Map<string, Promise<Loaded>>();
const failed = new Set<string>();

function readBaseMap(id: string): Promise<Loaded> {
  const current = loads.get(id);

  if (current) {
    return current;
  }

  const load = loadBaseMap(id).catch(() => {
    failed.add(id);
    return null;
  });

  loads.set(id, load);
  return load;
}

function preloadBaseMaps(ids: Iterable<string>): Promise<Loaded[]> {
  const maps = [...ids];

  if (maps.length > 0) {
    void preloadMapVisual().catch(() => null);
  }

  return Promise.all(maps.map((id) => reloadBaseMap(id)));
}

function reloadBaseMap(id: string) {
  if (failed.delete(id)) {
    loads.delete(id);
  }

  return readBaseMap(id);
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
  return use(readBaseMap(id));
}

export function usePracticeMap(id: string) {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const drawing = useBaseMap(id);

  function retry() {
    void reloadBaseMap(id);
    refresh();
  }

  return { drawing, retry };
}
