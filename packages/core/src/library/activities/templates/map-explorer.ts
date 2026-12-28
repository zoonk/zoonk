import { saysPhrase } from "@zoonk/utils/says-phrase";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, slugSchema } from "../activity-schemas";
import { describeBaseMaps, getActivityBaseMap, isOnBaseMap } from "../base-maps";
import { type ActivityIssue, defineActivityTemplate } from "../define-activity-template";
import { mapRegions, readRegions, regionName, regionTargetSchema } from "../map-regions";
import { words } from "./_utils/practice-words";
import { duplicateIssues, issue } from "./_utils/template-helpers";

const PLACES_TARGET = 8;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const MAX_CATEGORIES = 6;

const placeSchema = z
  .object({
    id: idSchema,
    label: labelSchema,
    latitude: z.number().min(-MAX_LATITUDE).max(MAX_LATITUDE),
    longitude: z.number().min(-MAX_LONGITUDE).max(MAX_LONGITUDE),
    reveals: explanationSchema,
  })
  .strict();

const mapFields = z.strictObject({
  baseMapId: slugSchema,
  places: uniqueIdsSchema(placeSchema, { min: 0 }).describe(aimForItems(PLACES_TARGET)),
  target: regionTargetSchema.optional(),
});

type MapExplorerFields = z.infer<typeof mapFields>;

function targetIssues({ baseMapId, places, target }: MapExplorerFields) {
  if (!target) {
    return [];
  }

  const regions = new Set(mapRegions(baseMapId).map(({ id }) => id));
  const { ids, count, legend } = target;
  const listed = new Set(legend?.map(({ id }) => id));
  const classes = new Set(legend?.flatMap((item) => item.category ?? []));

  return [
    ...duplicateIssues(ids, "fields.target.ids", "Region"),
    places.length > 0 &&
      issue("inconsistentFields", "fields.places", "Use an empty places list for a region target."),
    (ids.length < count || ids.length >= regions.size) &&
      issue(
        "missingInteraction",
        "fields.target.ids",
        "Give enough correct regions to pick and leave at least one incorrect region.",
      ),
    [...ids, ...listed].some((id) => !regions.has(id)) &&
      issue("unknownAsset", "fields.target", "Use selectable region ids from this base map."),
    legend &&
      (ids.some((id) => !listed.has(id)) ||
        legend.some((item) =>
          classes.size > 0 ? !item.category || item.value !== undefined : item.value === undefined,
        ) ||
        classes.size > MAX_CATEGORIES) &&
      issue(
        "inconsistentFields",
        "fields.target.legend",
        "Use one confirmed value per region or up to six categories. Include every correct region.",
      ),
    (!legend || classes.size > 0) &&
      target.unit !== undefined &&
      issue("inconsistentFields", "fields.target.unit", "Only a numeric legend has a unit."),
  ].filter((item) => item !== false && item !== undefined);
}

function mapExplorerIssues(fields: MapExplorerFields): ActivityIssue[] {
  const map = getActivityBaseMap(fields.baseMapId);

  if (!map) {
    return [issue("unknownAsset", "fields.baseMapId", `No base map "${fields.baseMapId}"`)];
  }

  if (fields.target) {
    return targetIssues(fields);
  }

  if (fields.places.length < 2) {
    return [issue("missingInteraction", "fields.places", "Give at least two places to explore.")];
  }

  return fields.places
    .map((place, index) => ({ index, place }))
    .filter(({ place }) => !isOnBaseMap(map, place))
    .map(({ index, place }) =>
      issue(
        "inconsistentFields",
        `fields.places.${index}`,
        `"${place.label}" is outside the "${map.id}" base map`,
      ),
    );
}

export const mapExplorerTemplate = defineActivityTemplate({
  checks: ["choice", "interaction"],
  checksFor: (fields) => (fields.target ? ["interaction"] : ["choice"]),
  cueProblem: ({ fields: { baseMapId, target }, lines, prompt, locale }) => {
    if (!target) {
      return null;
    }

    const names = new Intl.DisplayNames([locale], { type: "region" });
    const given = words(prompt);

    const answers = mapRegions(baseMapId)
      .flatMap((region) =>
        target.ids.includes(region.id) ? [region.name, regionName(region, names)] : [],
      )
      .map((name) => words(name))
      .filter((phrase) => !saysPhrase({ phrase, text: given }));

    if (lines.some((line) => answers.some((phrase) => saysPhrase({ phrase, text: words(line) })))) {
      return "practice: Keep the correct region out of hints and bridge unless it is the stated target.";
    }

    return null;
  },
  description: `Tap where a place is. Select one or more regions directly by shape on an unlabeled map of countries, continents or states. Grade one or a few taps, accepting any of the valid regions. Use this for locating places instead of a picture with numbered choices. A result can shade regions by confirmed DATA. For exploring clues instead, tap marked places with real coordinates inside the map and answer a choice question. Base maps: ${describeBaseMaps()}.`,
  drawsData: {
    acceptsCategories: true,
    count: (fields) => fields.target?.legend?.length ?? 0,
    fill: (fields, { cells, unit }) => {
      const { target } = fields;

      if (!target?.legend) {
        return fields;
      }

      const legend = target.legend.map(({ id }, index) => {
        const cell = cells[index];

        return !cell || cell.value === null
          ? { category: cell?.printed, id }
          : { id, value: cell.value };
      });

      return {
        ...fields,
        target: {
          count: target.count,
          ids: target.ids,
          legend,
          ...(unit && cells[0]?.value !== null && { unit }),
        },
      };
    },
    instructions: `For world-continents, use these ids: ${mapRegions("world-continents")
      .map((region) => region.id)
      .join(
        ", ",
      )}. To locate regions use interaction, places: [] and target: { count, ids }. Give every correct region id from MAP_REGION_IDS, even when the learner only picks one. The count is how many different regions to tap. Name the requested number in the prompt. Do not mark or name the solution in hints. Omit data for simple location. Only with confirmed DATA, add target.legend as [{ id }, ...] and data as { table, observations } in matching row order, one column. Code copies each published category or value and the unit. Never invent facts about places. For a clue map or an explanation instead, omit target and give at least two places with coordinates and reveals. Use choice for its check and mark illustrative data as an example.`,
    problems: ({ baseMapId, target }, { cells, language }) => {
      const regions = mapRegions(baseMapId);
      const names = new Intl.DisplayNames([language], { type: "region" });

      return cells.flatMap((cell, index) => {
        const id = target?.legend?.[index]?.id;
        const region = regions.find((item) => item.id === id);

        const labels = region
          ? [region.name, region.id, regionName(region, names), ...region.aliases]
          : [];

        return labels.some((name) => normalizeString(name) === normalizeString(cell.row)) &&
          cell.column === cells[0]?.column
          ? []
          : [
              `Use a single column and bind each region to its own row. Check "${cell.row}" for ${id}.`,
            ];
      });
    },
  },
  expected: ({ target }) =>
    target ? { count: target.count, ids: target.ids, kind: "selection" } : null,
  fields: mapFields,
  id: "mapExplorer",
  needsData: (fields) => !fields.target || Boolean(fields.target.legend),
  presentation: {
    exercise:
      "Unlabeled regions, where tapping one answers, or numbered places to open one by one before the question shows.",
    result: "Target regions or choice feedback.",
  },
  readAnswer: ({ baseMapId, target }, answer) =>
    target ? readRegions({ answer, baseMapId, target }) : undefined,
  verify: mapExplorerIssues,
  verifyCheck: ({ fields: { target }, data, practice, image }) => {
    const source = data && "source" in data ? data.drawnFrom : null;

    return [
      target && (!practice || image)
        ? issue(
            "invalidSchema",
            "practice",
            "A map target needs a practice without a separate picture.",
          )
        : null,
      target?.legend && (!source || source.observations.length !== target.legend.length)
        ? issue(
            "missingDataSource",
            "data",
            "Draw every region value or class from a confirmed table.",
          )
        : null,
    ].filter((item) => item !== null);
  },
});
