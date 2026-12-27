import { z } from "zod";
import { idSchema, optionTextSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { aimForItems } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";
import { timelineTargets } from "./_utils/timeline";

const ANCHORS_TARGET = 4;
const EVENTS_TARGET = 6;

const datedSchema = z
  .object({ id: idSchema, label: optionTextSchema, year: z.number().int() })
  .strict();

const timelineFields = z
  .object({
    anchors: z
      .array(z.object({ label: optionTextSchema, year: z.number().int() }).strict())
      .min(1)
      .describe(aimForItems(ANCHORS_TARGET)),
    end: z.number().int(),
    events: uniqueIdsSchema(datedSchema, { min: 2 }).describe(aimForItems(EVENTS_TARGET)),
    start: z.number().int(),
  })
  .strict();

type TimelineFields = z.output<typeof timelineFields>;

function timelineIssues(fields: TimelineFields) {
  const years = [...fields.anchors, ...fields.events].map((item) => item.year);

  return [
    [fields.start, fields.end, ...years].includes(0) &&
      issue("inconsistentFields", "fields", "There is no year zero between 1 BCE and 1 CE"),
    fields.end <= fields.start &&
      issue("missingInteraction", "fields", "The timeline has no range"),
    years.some((year) => year < fields.start || year > fields.end) &&
      issue("inconsistentFields", "fields.events", "An event is outside the timeline"),
    new Set(fields.events.map((event) => event.year)).size !== fields.events.length &&
      issue(
        "inconsistentFields",
        "fields.events",
        "Two events share a year, so their order is unclear",
      ),
  ].filter((item) => item !== false);
}

export const timelineTemplate = defineActivityTemplate({
  checks: ["interaction", "choice"],
  description:
    "Place events on a true-to-scale axis to see how far apart they really are. Ask when each event happened. Whole years are negative for BCE and skip zero. Guesses must be near the date and respect the anchors. Fills: the axis range, anchor events with dates, the events to place and the check question.",
  expected: (fields) => ({ kind: "timeline", targets: timelineTargets(fields) }),
  fields: timelineFields,
  id: "timeline",
  needsData: false,
  presentation: {
    exercise:
      "Axis with anchors. One event at a time to move to its place. One close enough goes to its real year, another says earlier or later.",
    result: "Actual years compared with placements.",
  },
  verify: (fields) => timelineIssues(fields),
});
