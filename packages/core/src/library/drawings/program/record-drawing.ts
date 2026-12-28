import "server-only";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { transform } from "sucrase";
import { z } from "zod";
import { DRAWING_SOUNDS } from "../drawing-contract";
import { drawLand } from "./draw-land";
import { DRAWING_KIT, DRAWING_LIMITS } from "./drawing-kit";
import { findForbidden } from "./find-forbidden";
import { runInQuickJs } from "./run-in-quickjs";

const LIMIT_MS = 6000;
const SHOWN_LINE = 140;
const MOST_FORBIDDEN = 20;

export type DrawingState = Record<string, boolean | number | string>;

const stateSchema = z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]));
const pictureIndexSchema = z.int().nullable();

const recordedMoveSchema = z.object({
  id: z.string(),
  label: z.string(),
  stops: z.array(z.object({ label: z.string(), to: z.string() })).optional(),
  to: z.string().optional(),
});

/** A sound no app plays is left out. */
const soundSchema = z
  .string()
  .transform((name) => DRAWING_SOUNDS.find((sound) => sound === name))
  .optional();

const recordedPlaceSchema = z.object({
  film: z
    .array(
      z.object({
        ms: z.number(),
        picture: pictureIndexSchema,
        sound: soundSchema,
        steady: z.boolean().optional(),
      }),
    )
    .max(DRAWING_LIMITS.film, `has more than ${String(DRAWING_LIMITS.film)} pictures`),
  label: z.string(),
  moves: z.array(recordedMoveSchema),
  picture: pictureIndexSchema,
  result: z.record(z.string(), z.unknown()),
  state: stateSchema,
});

const recordedSchema = z.object({
  action: z.string().nullable(),
  cases: z.array(stateSchema),
  icons: z.array(z.string()),
  pictures: z
    .array(z.string().max(DRAWING_LIMITS.picture, "is too much markup for one picture"))
    .max(
      DRAWING_LIMITS.pictures,
      `has more than ${String(DRAWING_LIMITS.pictures)}: make it smaller`,
    )
    .refine(
      (pictures) => pictures.reduce((sum, { length }) => sum + length, 0) <= DRAWING_LIMITS.markup,
      "is too much markup: make it smaller",
    ),
  /** By the state's own key (`stateKey`). */
  places: z
    .record(z.string(), recordedPlaceSchema)
    .refine(
      (places) => Object.keys(places).length <= DRAWING_LIMITS.places,
      `has more than ${String(DRAWING_LIMITS.places)} to be at: make it smaller`,
    ),
  problems: z.array(z.string()),
  start: stateSchema,
  tries: z.array(stateSchema),
  /** Pictures the library doesn't have, and what each one looks like. */
  wanted: z.record(z.string(), z.string()),
});

export type RecordedPlace = z.infer<typeof recordedPlaceSchema>;
export type RecordedMove = z.infer<typeof recordedMoveSchema>;
export type RecordedDrawing = z.infer<typeof recordedSchema>;

export function stateKey(state: DrawingState): string {
  return JSON.stringify(
    Object.fromEntries(Object.entries(state).toSorted(([a], [b]) => (a < b ? -1 : 1))),
  );
}

export function placeAt(
  { places, start }: Pick<RecordedDrawing, "places" | "start">,
  state: DrawingState,
): RecordedPlace | undefined {
  return places[stateKey({ ...start, ...state })];
}

export function lastPicture(place: RecordedPlace): number | null {
  return place.film.at(-1)?.picture ?? place.picture;
}

function failed(...problems: readonly string[]): RecordedDrawing {
  return {
    action: null,
    cases: [],
    icons: [],
    pictures: [],
    places: {},
    problems: [...problems],
    start: {},
    tries: [],
    wanted: {},
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Drops the module lines a model sometimes adds and gives the program a scope of its own, where it
 * can name things as it likes. The line count stays, so an error's line is the program's own.
 */
function compile(program: string): string {
  const { code } = transform(program.replaceAll(/^\s*(?:import|export default)\b.*$/gmu, ""), {
    disableESTransforms: true,
    jsxFragmentPragma: "__Fragment",
    jsxPragma: "__h",
    jsxRuntime: "classic",
    production: true,
    transforms: ["typescript", "jsx"],
  });

  return `(() => { ${code}\n})();`;
}

/** Shows the program's own line where the kit noted only its number. */
function withLines(problems: readonly string[], code: string): string[] {
  const lines = code.split("\n");

  return problems.map((problem) =>
    problem.replace(/ @(?<line>\d+)$/u, (_, line: string) => {
      const text = lines[Number(line) - 1]?.trim();
      return text ? `, in: ${text.slice(0, SHOWN_LINE)}` : "";
    }),
  );
}

/**
 * Plays everything a drawing's program can do and writes down each picture as markup. `from` adds
 * the states a lesson opens the drawing at, so every screen's place is among them. A program that
 * fails is an answer with its problems, for whoever wrote it to solve.
 */
export async function recordDrawing(
  program: string,
  from: readonly DrawingState[] = [],
): Promise<RecordedDrawing> {
  let code = "";

  try {
    code = compile(program);
    // oxlint-disable-next-line zoonk/no-silent-catch -- A program that doesn't compile is a failed check, returned with its message.
  } catch (error) {
    return failed(`the program doesn't compile: ${messageOf(error)}`);
  }

  const run = await runInQuickJs({
    call: `record(${JSON.stringify(from)})`,
    limitMs: LIMIT_MS,
    sources: [
      { code: DRAWING_KIT, name: "kit.js" },
      { code, name: "drawing.js" },
    ],
  });

  if (run.status === "timeout") {
    return failed(`it took more than ${String(LIMIT_MS / 1000)} seconds`);
  }

  if (run.status === "failed") {
    const line = /drawing\.js:(?<line>\d+)/u.exec(run.stack)?.groups?.line;

    return failed(
      withLines([`the program doesn't run: ${run.message}${line ? ` @${line}` : ""}`], code)[0] ??
        run.message,
    );
  }

  const recorded = recordedSchema.safeParse(parseJsonOrNull(run.value));

  if (!recorded.success) {
    const issues = recorded.error.issues
      .slice(0, 3)
      .map(({ message, path }) => `${path.map(String).join(".")} ${message}`);

    return failed(`the tool isn't as asked: ${issues.join("; ")}`);
  }

  const land = await drawLand(recorded.data.pictures);
  const problems = [...withLines(recorded.data.problems, code), ...land.problems];
  const forbidden = new Set(land.pictures.flatMap((markup) => findForbidden(markup)));

  // Without its pictures, so none of them can reach a page.
  return forbidden.size > 0 || land.pictures.length < recorded.data.pictures.length
    ? failed(...[...forbidden].slice(0, MOST_FORBIDDEN), ...problems)
    : { ...recorded.data, pictures: land.pictures, problems };
}
