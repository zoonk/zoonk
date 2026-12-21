import { z } from "zod";
import { idSchema, uniqueIdsSchema } from "../steps/contract/content-schemas";
import { type ActivityAnswer } from "./activity-answer-schema";
import { type BaseMapRegionIndex } from "./base-maps/base-map-index";
import selectable from "./base-maps/generated/selectable.json" with { type: "json" };

const MAX_PICKS = 5;

type Region = Pick<BaseMapRegionIndex, "aliases" | "id" | "name"> & {
  ordinal: number | null;
  position: string;
};

const maps: ReadonlyMap<string, readonly Region[]> = new Map(Object.entries(selectable));

export const regionTargetSchema = z.strictObject({
  count: z.int().positive().max(MAX_PICKS),
  ids: z.array(idSchema).min(1),
  legend: uniqueIdsSchema(
    z.strictObject({
      category: z.string().trim().min(1).optional(),
      id: idSchema,
      value: z.number().optional(),
    }),
    { min: 1 },
  ).optional(),
  unit: z.string().optional(),
});

export function mapRegions(baseMapId: string) {
  return maps.get(baseMapId) ?? [];
}

const localNames: Readonly<Record<string, string>> = {
  "Central-West": "Centro-Oeste",
  "Federal District": "Distrito Federal",
  North: "Norte",
  Northeast: "Nordeste",
  South: "Sul",
  Southeast: "Sudeste",
};

export function regionName(region: Region, names: Intl.DisplayNames) {
  if (/^[A-Z]{2}$/u.test(region.id)) {
    return names.of(region.id) ?? region.name;
  }

  if (names.resolvedOptions().locale.startsWith("pt")) {
    return localNames[region.name] ?? region.name;
  }

  return region.name;
}

export function readRegions({
  baseMapId,
  target,
  answer,
}: {
  baseMapId: string;
  target: z.infer<typeof regionTargetSchema>;
  answer: ActivityAnswer | null;
}) {
  const picked = answer?.kind === "selection" ? answer.ids : [];
  const regions = mapRegions(baseMapId);

  const valid =
    (!answer || answer.kind === "selection") &&
    picked.length <= target.count &&
    new Set(picked).size === picked.length &&
    picked.every((id) => regions.some((region) => region.id === id));

  return {
    complete: valid && picked.length === target.count,
    readings: { correct: target.ids, kind: "mapExplorer" as const, picked },
    valid,
  };
}
