import { z } from "zod";
import { type LessonThing } from "../_utils/lesson-curriculum";
import { type CountedThings, countedThingsSchema, describeCounted } from "./counted-things";
import { lessonMapSchema } from "./lesson-map-schema";

const IMAGE_SCENE_LIMITS = { maxLabels: 12, maxSupportingObjects: 2 } as const;

const IMAGE_SCENE_LAYOUTS = ["single", "comparison", "sequence"] as const;

const IMAGE_KINDS = ["diagram", "illustration", "map", "standardSymbol"] as const;

const imageKindSchema = z.enum([...IMAGE_KINDS, "board"]);

const BOARD_DIRECTIONS = ["down", "left", "right", "up"] as const;
const MAX_BOARD_SQUARES = 12;

const boardSquareSchema = z.object({
  /** The square the screen points at. */
  isMarked: z.boolean(),
  /** A letter or a short word written in it. */
  text: z.string().nullable(),
  /** One of the lesson's things, as its look. */
  thing: z.string().nullable(),
});

/** Squares in rows, from the top left. */
const imageBoardAnswerSchema = z.object({
  /** Where a thing on it moves, drawn as an arrow beside it. */
  arrow: z.enum(BOARD_DIRECTIONS).nullable(),
  rows: z
    .array(z.array(boardSquareSchema).min(1).max(MAX_BOARD_SQUARES))
    .min(1)
    .max(MAX_BOARD_SQUARES),
});

/** Code draws it with the icons of the lesson's things, kept here so it can be planned again. */
const imageBoardSchema = imageBoardAnswerSchema.extend({
  things: z.array(z.object({ look: z.string(), name: z.string() })),
});

export type ImageBoard = z.infer<typeof imageBoardSchema>;

const imageLabelSchema = z.object({
  /** In English; "on the old price tag" for an object's own text. */
  target: z.string(),
  /** Exactly as it appears in the image, in the lesson's language. */
  text: z.string(),
});

/**
 * Everything but the labels is in English: image models follow English best, and an image without
 * text is then one scene for every language.
 */
export const imageSceneSchema = z.object({
  /** Only with the `board` kind. */
  board: imageBoardSchema.nullish(),
  /** Drawn by code from one picture of the thing, never planned by a model. */
  counted: countedThingsSchema.nullish(),
  focalObject: z.string(),
  /**
   * A diagram is calculated and drawn by code, a map drawn by code from real map data, and an
   * illustration by an image model, as are scenes without it.
   */
  kind: imageKindSchema.optional(),
  labels: z.array(imageLabelSchema),
  layout: z.enum(IMAGE_SCENE_LAYOUTS),
  /** What a drawn map shows. */
  map: lessonMapSchema.optional(),
  motion: z.string().nullable(),
  relation: z.string().nullable(),
  supportingObjects: z.array(z.string()),
});

export type ImageScene = z.infer<typeof imageSceneSchema>;

/** A picture that can't carry text is never asked for labels, and who draws it is decided last, from the planned scene. */
export function imageSceneAnswerSchema({
  hasThings,
  textAllowed,
}: {
  hasThings: boolean;
  textAllowed: boolean;
}) {
  const scene = imageSceneSchema.omit({
    board: true,
    counted: true,
    kind: true,
    map: true,
    ...(!textAllowed && { labels: true }),
  });

  return hasThings
    ? scene.extend({ board: imageBoardAnswerSchema.nullable(), kind: imageKindSchema })
    : scene.extend({ kind: z.enum(IMAGE_KINDS) });
}

/** The model names a thing as the lesson does or by its look, and a row it left short is filled in. */
function normalizeBoard({
  board,
  things,
}: {
  board: z.infer<typeof imageBoardAnswerSchema>;
  things: readonly LessonThing[];
}): ImageBoard {
  const width = Math.max(...board.rows.map((row) => row.length));

  const toLook = (thing: string | null) =>
    things.find(({ look, name }) =>
      [look, name].some((word) => word.toLowerCase() === thing?.trim().toLowerCase()),
    )?.look ?? null;

  return {
    arrow: board.arrow,
    rows: board.rows.map((row) =>
      Array.from({ length: width }, (_, index) => {
        const square = row[index];
        const thing = toLook(square?.thing ?? null);

        // A thing the lesson doesn't list has no icon, so its word is written instead.
        const text = square?.text?.trim() || (thing ? null : (square?.thing?.trim() ?? null));
        return { isMarked: square?.isMarked ?? false, text: text || null, thing };
      }),
    ),
    things: [...things],
  };
}

function describeBoard({ arrow, rows }: ImageBoard): string {
  const lines = rows.map((row) =>
    row
      .map(
        ({ isMarked, text, thing }) =>
          [thing, text && `"${text}"`, isMarked && "marked"].filter(Boolean).join(" ") || "empty",
      )
      .join(" | "),
  );

  return `Drawn as a board of squares, row by row from the top: ${lines.join(" / ")}.${arrow ? ` Beside it, an arrow pointing ${arrow}.` : ""}`;
}
/** Scene fields are joined into sentences, so their own trailing periods are dropped. */
function cleanText(value: string): string {
  return value.trim().replace(/[.\s]+$/u, "");
}

function toOptionalText(value: string | null): string | null {
  return cleanText(value ?? "") || null;
}

/**
 * No label is dropped for its length: the picture's alt reads every text to learners, so a picture
 * drawn without one is rejected by its check however often it's redrawn.
 */
export function normalizeImageScene(
  scene: Omit<ImageScene, "board" | "counted" | "labels"> &
    Partial<Pick<ImageScene, "labels">> & { board?: z.infer<typeof imageBoardAnswerSchema> | null },
  things: readonly LessonThing[] = [],
): ImageScene {
  const board = scene.kind === "board" && scene.board ? scene.board : null;

  const labels = (scene.labels ?? [])
    .map((label) => ({ target: label.target.trim(), text: label.text.trim() }))
    .filter((label) => label.text.length > 0)
    .slice(0, IMAGE_SCENE_LIMITS.maxLabels);

  return {
    ...(board && { board: normalizeBoard({ board, things }) }),
    focalObject: cleanText(scene.focalObject),
    ...(scene.kind && { kind: scene.kind === "board" && !board ? "diagram" : scene.kind }),
    labels,
    layout: scene.layout,
    motion: toOptionalText(scene.motion),
    relation: toOptionalText(scene.relation),
    supportingObjects: scene.supportingObjects
      .map((item) => cleanText(item))
      .filter(Boolean)
      .slice(0, IMAGE_SCENE_LIMITS.maxSupportingObjects),
  };
}

/** The scene of things to count, which needs no plan. */
export function toCountedScene(counted: CountedThings): ImageScene {
  return {
    counted,
    focalObject: counted.look,
    labels: [],
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: [],
  };
}

/** The same fields always give the same text, so the same scene gets the same key. */
export function describeImageScene(scene: ImageScene): string {
  if (scene.board) {
    return describeBoard(scene.board);
  }

  if (scene.counted) {
    return `Drawn by code: ${describeCounted(scene.counted)}.`;
  }

  const labels = scene.labels.map((label) => `"${label.text}" ${label.target}`);

  return [
    scene.kind === "diagram" && "Drawn as an exact diagram.",
    scene.kind === "map" && "Drawn from real map data.",
    `Layout: ${scene.layout}.`,
    `Focal object: ${scene.focalObject}.`,
    scene.supportingObjects.length > 0 &&
      `Supporting objects: ${scene.supportingObjects.join("; ")}.`,
    scene.relation && `Relation: ${scene.relation}.`,
    scene.motion && `Motion: ${scene.motion}.`,
    labels.length > 0 ? `Labels: ${labels.join("; ")}.` : "No text.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The scene as the models that draw it in code read it, its labels listed apart from the rest. */
export function describeSceneInput({
  alt,
  corrections = [],
  palette,
  scene,
}: {
  alt?: string | null;
  corrections?: readonly string[];
  palette?: string;
  scene: ImageScene;
}): string {
  const text = scene.labels.map((label) => `- "${label.text}" ${label.target}`).join("\n");

  return [
    `SCENE: ${describeImageScene({ ...scene, labels: [] }).replace(/ No text\.$/u, "")}`,
    `ALT: ${alt || "none"}`,
    text ? `TEXT:\n${text}` : "TEXT: none",
    palette && `PALETTE:\n${palette}`,
    corrections.length > 0 &&
      `The last drawing was rejected for:\n${corrections.map((problem) => `- ${problem}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}
