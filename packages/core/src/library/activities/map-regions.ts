import { THEMATIC_BASE_MAP_IDS } from "@zoonk/ai/tasks/visuals/visual-schema";
import { z } from "zod";
import { idSchema, uniqueIdsSchema } from "../steps/contract/content-schemas";
import { type ActivityAnswer } from "./activity-answer-schema";
import { type BaseMapRegionIndex, baseMapIndex } from "./base-maps/base-map-index";

const MAX_PICKS = 5;
const maps: ReadonlySet<string> = new Set([...THEMATIC_BASE_MAP_IDS, "world-continents"]);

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
  if (!maps.has(baseMapId)) {
    return [];
  }

  return (
    baseMapIndex[baseMapId]?.regions.filter(
      (region) => region.assignable || baseMapId === "world-continents",
    ) ?? []
  );
}

const localNames: Readonly<Record<string, string>> = {
  "Central-West": "Centro-Oeste",
  "Federal District": "Distrito Federal",
  North: "Norte",
  Northeast: "Nordeste",
  South: "Sul",
  Southeast: "Sudeste",
};

export function regionName(region: BaseMapRegionIndex, names: Intl.DisplayNames) {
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
