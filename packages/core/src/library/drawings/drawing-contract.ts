import { z } from "zod";

const CORNERS = 4;

/** What a drawing plays as it moves: short tones each app makes by itself. */
export const DRAWING_SOUNDS = ["click", "ding", "dong", "pop", "thud"] as const;

const OUTLINE = /^(?:[MLC](?:-?\d+(?:\.\d+)?(?: |(?=[MLCZ])|$))+|Z)+$/u;

const indexSchema = z.int().min(0);
const colorSchema = indexSchema.meta({ description: "An index into the drawing's `colors`" });
const hexSchema = z.string().regex(/^#[\da-f]{8}$/u);

const pointSchema = z.object({ x: z.number(), y: z.number() }).strict();

export const drawingAreaSchema = z
  .object({ height: z.number(), width: z.number(), x: z.number(), y: z.number() })
  .strict()
  .meta({ description: "A part of the drawing, in its own units", id: "DrawingArea" });

export type DrawingArea = z.infer<typeof drawingAreaSchema>;

const shapeShape = {
  clip: drawingAreaSchema
    .extend({ round: z.number().optional() })
    .strict()
    .optional()
    .meta({ description: "Only what falls inside this rounded box is drawn" }),
  detail: z
    .literal(true)
    .optional()
    .meta({ description: "Left out when the drawing is shown small, as on the map" }),
  id: z
    .string()
    .meta({
      description:
        "The same id in two pictures is the same thing, which moves, grows and changes color from one to the other. The part before `/` names what a move touches",
    }),
  opacity: z.number().optional(),
  pivot: pointSchema.optional().meta({ description: "What it turns around, when not its middle" }),
  turn: z.number().optional().meta({ description: "Degrees, clockwise" }),
};

const strokeShape = {
  cap: z.enum(["round", "square"]).optional(),
  dash: z.array(z.number()).optional(),
  fill: colorSchema.optional(),
  join: z.enum(["bevel", "round"]).optional(),
  stroke: colorSchema.optional(),
  strokeWidth: z.number().optional(),
};

const outlineShape = {
  outline: z
    .string()
    .regex(OUTLINE)
    .meta({ description: "An SVG path of absolute `M`, `L`, `C` and `Z` steps only" }),
};

const placedShape = drawingAreaSchema.shape;

const boxSchema = z
  .object({
    ...shapeShape,
    ...placedShape,
    ...strokeShape,
    corners: z
      .array(z.number())
      .length(CORNERS)
      .optional()
      .meta({
        description:
          "Each corner's radius from the top left, clockwise, when they differ; otherwise `round`",
      }),
    kind: z.literal("box"),
    round: z.number().optional(),
  })
  .strict();

const pathSchema = z
  .object({ ...shapeShape, ...strokeShape, ...outlineShape, kind: z.literal("path") })
  .strict();

const imageSchema = z
  .object({
    ...shapeShape,
    ...placedShape,
    gray: z.literal(true).optional(),
    icon: z.string().meta({ description: "A name in the drawing's `icons`" }),
    kind: z.literal("image"),
  })
  .strict();

const textSchema = z
  .object({
    ...shapeShape,
    anchor: z.enum(["end", "middle"]).optional(),
    color: colorSchema,
    font: z.enum(["mono", "serif"]).optional(),
    halo: z.object({ color: colorSchema, width: z.number() }).strict().optional(),
    kind: z.literal("text"),
    size: z.number(),
    text: z.string(),
    underline: z.literal(true).optional(),
    weight: z.int(),
    width: z
      .number()
      .meta({
        description:
          "Its width as measured on the server. A font that draws it wider is squeezed into it",
      }),
    x: z.number().meta({ description: "Its left edge, whatever its `anchor`" }),
    y: z.number().meta({ description: "Its baseline" }),
  })
  .strict();

const drawingShapeSchema = z
  .discriminatedUnion("kind", [boxSchema, imageSchema, pathSchema, textSchema])
  .meta({ id: "DrawingShape" });

export type DrawingShape = z.infer<typeof drawingShapeSchema>;

const pictureSchema = z
  .object({
    shapes: z
      .array(indexSchema)
      .meta({ description: "Indexes into the drawing's `shapes`, from the back to the front" }),
    spots: z
      .array(drawingAreaSchema.extend({ id: z.string(), round: z.number() }).strict())
      .meta({ description: "Where each thing a finger can touch is, by its move's id" }),
  })
  .strict();

const placeIndexSchema = indexSchema.meta({ description: "An index into the drawing's `places`" });

const moveBase = {
  id: z.string(),
  label: z.string().meta({ description: "What it does, for a screen reader" }),
};

const drawingMoveSchema = z
  .discriminatedUnion("kind", [
    z.object({ ...moveBase, kind: z.literal("tap"), to: placeIndexSchema }).strict(),
    z
      .object({
        ...moveBase,
        kind: z.literal("drag"),
        stops: z
          .array(z.object({ label: z.string(), to: placeIndexSchema }).strict())
          .min(2)
          .meta({ description: "Every place it can be let go at, in order along its way" }),
      })
      .strict(),
  ])
  .meta({ id: "DrawingMove" });

export type DrawingMove = z.infer<typeof drawingMoveSchema>;

const frameSchema = z
  .object({
    ms: z.number().meta({ description: "How long the change into `picture` takes" }),
    picture: indexSchema,
    sound: z.enum(DRAWING_SOUNDS).optional().meta({ description: "Played as it starts" }),
    steady: z
      .literal(true)
      .optional()
      .meta({ description: "At one speed, instead of starting and ending slowly" }),
  })
  .strict();

const placeSchema = z
  .object({
    film: z
      .array(frameSchema)
      .meta({
        description: "What the button plays from here. Empty when there's nothing to press",
      }),
    half: z
      .literal(true)
      .optional()
      .meta({ description: "The try is only half made here, so nothing answers it yet" }),
    label: z.string().meta({ description: "What the drawing shows, for a screen reader" }),
    moves: z.array(drawingMoveSchema),
    picture: indexSchema,
  })
  .strict();

export type DrawingPlace = z.infer<typeof placeSchema>;

const bookShape = {
  colors: z.array(z.object({ day: hexSchema.nullable(), night: hexSchema.nullable() }).strict()),
  height: z.number(),
  pictures: z.array(pictureSchema).min(1),
  places: z.array(placeSchema).min(1),
  shapes: z.array(drawingShapeSchema).min(1),
  width: z.number(),
};

function* bookIndexes(book: z.infer<z.ZodObject<typeof bookShape>>) {
  for (const { shapes } of book.pictures) {
    yield* shapes.map((index) => ({ count: book.shapes.length, index, of: "shape" }));
  }

  for (const { film, moves, picture } of book.places) {
    yield* [picture, ...film.map((frame) => frame.picture)].map((index) => ({
      count: book.pictures.length,
      index,
      of: "picture",
    }));

    yield* moves
      .flatMap((move) => (move.kind === "tap" ? [move.to] : move.stops.map((stop) => stop.to)))
      .map((index) => ({ count: book.places.length, index, of: "place" }));
  }
}

/**
 * Every picture a drawing can show, as plain shapes any app draws by itself, and which touch leads
 * where. The program that drew them stays on the server.
 */
export const drawingBookSchema = z
  .object(bookShape)
  .strict()
  .superRefine((book, context) => {
    for (const { count, index, of } of bookIndexes(book)) {
      if (index >= count) {
        context.addIssue({ code: "custom", message: `There's no ${of} ${String(index)}` });
      }
    }
  });

export type DrawingBook = z.infer<typeof drawingBookSchema>;
