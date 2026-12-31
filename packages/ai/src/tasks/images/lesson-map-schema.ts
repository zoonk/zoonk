import { z } from "zod";

const MAP_COLORS = ["highlight", "yellow", "orange", "green", "teal", "blue", "purple"] as const;

const colorSchema = z.enum(MAP_COLORS).nullable();
export const MAP_MARKS = ["dot", "ring", "star", "stripedDisc"] as const;

const markSchema = z.enum(MAP_MARKS);

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model finds the places before it frames them. */
const viewSchema = z.object({
  west: z.number(),
  south: z.number(),
  east: z.number(),
  north: z.number(),
});

const pointSchema = z.object({ latitude: z.number(), longitude: z.number() });

const placeSchema = z.union([
  z.object({ kind: z.literal("area"), codes: z.array(z.string()) }),
  z.object({ kind: z.literal("point"), ...pointSchema.shape, mark: markSchema }),
  z.object({ kind: z.literal("inside"), codes: z.array(z.string()), mark: markSchema }),
  z.object({ kind: z.literal("surface"), ...pointSchema.shape }),
  z.object({ kind: z.literal("edge"), side: z.enum(["top", "bottom", "left", "right"]) }),
  z.object({
    kind: z.literal("legend"),
    sample: z.enum(["area", "border", ...MAP_MARKS, "line", "dashedLine"]),
    color: colorSchema,
  }),
]);

/** What a map shows, as codes and coordinates: core draws it from real map data. */
export const lessonMapSchema = z.object({
  view: viewSchema,
  inset: z
    .object({
      codes: z.array(z.string()),
      view: viewSchema,
      corner: z.enum(["topLeft", "topRight", "bottomLeft", "bottomRight"]).nullable(),
    })
    .nullable(),
  everyCountry: z.boolean(),
  areas: z.array(z.object({ codes: z.array(z.string()), color: colorSchema })),
  rivers: z.boolean(),
  routes: z.array(
    z.object({
      points: z.array(pointSchema),
      bySea: z.boolean(),
      arrow: z.boolean(),
      dashed: z.boolean(),
      inInset: z.boolean(),
    }),
  ),
  marks: z.array(z.object({ ...pointSchema.shape, mark: markSchema, inInset: z.boolean() })),
  labels: z.array(z.object({ text: z.string(), place: placeSchema, inInset: z.boolean() })),
});
/* oxlint-enable eslint/sort-keys */

export type LessonMap = z.infer<typeof lessonMapSchema>;
export type MapMark = (typeof MAP_MARKS)[number];
export type MapColor = (typeof MAP_COLORS)[number];
