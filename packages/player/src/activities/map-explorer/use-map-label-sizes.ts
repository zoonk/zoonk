"use client";

import { type MapPoint } from "@zoonk/learn/maps/map-viewport";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { measureDrawingLabel } from "../_utils/drawing-label";

type MapLabelSize = { height: number; offsetX: number; offsetY: number; width: number };

export function useMapLabelSizes(labelKey: string, pixelSize: number) {
  const elements = useRef(new Map<number, SVGTextElement>());

  const [cache, setCache] = useState<{
    labelKey: string;
    pixelSize: number;
    sizes: Readonly<Record<number, MapLabelSize>>;
    streets: Readonly<Record<string, readonly MapPoint[]>>;
  } | null>(null);

  const measureLabel = useCallback((index: number, element: SVGTextElement | null) => {
    if (element) {
      elements.current.set(index, element);
    } else {
      elements.current.delete(index);
    }
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const map = [...elements.current.values()][0]?.closest('[data-slot="base-map"]');
      const paths = map?.querySelectorAll<SVGPathElement>("[data-street]") ?? [];

      const streets = Object.fromEntries(
        [...paths].map((street): [string, readonly MapPoint[]] => {
          // The map generator emits M/L vertices. Arc-length samples can cut across a bend.
          const vertices = (street.getAttribute("d") ?? "").matchAll(
            /[ML](?<x>-?\d+(?:\.\d+)?),(?<y>-?\d+(?:\.\d+)?)/gu,
          );

          return [
            street.dataset.street ?? "",
            Array.from(vertices, ([, x, y]) => ({ x: Number(x), y: Number(y) })),
          ];
        }),
      );

      const sizes = Object.fromEntries(
        [...elements.current].map(([index, element]): [number, MapLabelSize] => [
          index,
          measureDrawingLabel({ element, pixelSize }),
        ]),
      );

      const next = { labelKey, pixelSize, sizes, streets };
      setCache((known) => (JSON.stringify(known) === JSON.stringify(next) ? known : next));
    };

    measure();
    const observer = new ResizeObserver(measure);

    for (const element of elements.current.values()) {
      observer.observe(element);
    }

    document.fonts.addEventListener("loadingdone", measure);

    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [labelKey, pixelSize]);

  const sizes: Readonly<Record<number, MapLabelSize>> =
    cache?.labelKey === labelKey && cache.pixelSize === pixelSize ? cache.sizes : {};

  const streets =
    cache?.labelKey === labelKey && cache.pixelSize === pixelSize ? cache.streets : {};

  return { measureLabel, sizes, streets };
}
