import { SHARED_LIBRARY_IMAGE } from "@/lib/image-files";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { type ImagePalette, getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { generateLessonDiagram } from "@zoonk/ai/tasks/images/lesson-diagram";
import {
  DiagramFlawError,
  readDiagramShapes,
} from "@zoonk/core/library/media/_utils/diagram-shapes";
import { renderDiagram } from "@zoonk/core/library/media/_utils/render-diagram";
import sharp from "sharp";
import { type LessonDiagramInput, type PaletteRole, TEST_CASES } from "./test-cases";

const TASK_ID = "lesson-diagram";
const USABLE_SCORE = 10;
const REJECTED_SCORE = 4;

type LessonDiagramOutput = { plan: string; problems: string[]; shapes: string };

const PALETTE = getImagePalette("science");
const HEX = /#[\da-f]{6}/iu;
const WHITE = "#FFFFFF";

function toHex(channels: Iterable<number>): string {
  return `#${[...channels].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** The color most of the picture is drawn in, white aside. */
async function readMainColor(image: Uint8Array): Promise<string> {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const starts = Array.from(
    { length: data.length / info.channels },
    (_, index) => index * info.channels,
  );

  const counts = new Map<string, number>();

  starts.forEach((start) => {
    const hex = toHex(data.subarray(start, start + 3));
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  });

  counts.delete(WHITE);
  return [...counts].reduce((best, next) => (next[1] > best[1] ? next : best), ["", 0])[0];
}

/** A lesson's pictures of one thing keep its colors, so the thing is drawn in its palette role. */
async function findColorProblems({
  image,
  mainColor,
  palette,
}: Pick<LessonDiagramInput, "mainColor"> & { image: Uint8Array; palette: ImagePalette }): Promise<
  string[]
> {
  const expected = mainColor && HEX.exec(String(palette.colors[1]))?.[0].toUpperCase();
  const drawn = expected ? await readMainColor(image) : null;

  return expected && drawn !== expected
    ? [`it's mostly ${String(drawn)}, not the palette's surface ${expected}`]
    : [];
}

/** The hex each palette role is drawn in, as the diagram prompt hands the palette over. */
function readRoles({ accent, colors, lines }: ImagePalette): Map<string, PaletteRole> {
  const [parts, surface, third] = colors;

  const roles: [PaletteRole, string | undefined][] = [
    ["surface", surface],
    ["parts", parts],
    ["lines", lines ?? third],
    ["accent", accent],
  ];

  return new Map(
    roles.map(([role, color]) => [HEX.exec(String(color))?.[0].toUpperCase() ?? "", role]),
  );
}

/** Colors drawn by every diagram whatever its palette: the page and a grid's lines. */
const SHARED_COLORS = new Set([WHITE, "#CBD5E1"]);

const NAMED_COLORS: Record<string, string> = { none: "", white: WHITE };

/** A color as the renderer reads it, so a name, `rgb()` or quotes can't pass for another color. */
function readColor(value: string): string {
  const color = value.trim().toLowerCase();
  return NAMED_COLORS[color] ?? (/^#[\da-f]{6}$/u.test(color) ? color.toUpperCase() : color);
}

/**
 * A thing drawn in another role, or off the palette, reads as a different thing on the next
 * screen. Each role listed must be drawn, and accent, which singles a part out, only when listed.
 */
function findRoleProblems({
  palette,
  roles,
  shapes,
}: Pick<LessonDiagramInput, "roles"> & { palette: ImagePalette; shapes: string }): string[] {
  if (!roles) {
    return [];
  }

  const byColor = readRoles(palette);

  const drawn = [...readDiagramShapes(shapes).matchAll(/(?:fill|stroke)="(?<color>[^"]*)"/gu)]
    .map((match) => readColor(String(match.groups?.color)))
    .filter((color) => color && !SHARED_COLORS.has(color));

  const offPalette = [...new Set(drawn.filter((color) => !byColor.has(color)))];
  const used = new Set(drawn.flatMap((color) => byColor.get(color) ?? []));
  const singledOut = used.has("accent") && !roles.includes("accent");

  return [
    ...offPalette.map((color) => `it draws in ${color}, off the palette`),
    ...(singledOut ? ["it uses accent"] : []),
    ...roles.filter((role) => !used.has(role)).map((role) => `it draws nothing in ${role}`),
  ];
}

/** What production would do with the drawing: refuse it in code, or reject it once it's looked at. */
async function findProblems({
  alt,
  diagram,
  language,
  mainColor,
  regularTexts = [],
  roles,
  scene,
}: LessonDiagramInput & {
  diagram: Awaited<ReturnType<typeof generateLessonDiagram>>["data"];
}): Promise<string[]> {
  const bold = diagram.labels
    .filter((label) => label.weight === "bold" && regularTexts.includes(label.text))
    .map((label) => `"${label.text}" is drawn bold, not as ordinary text`);

  if (bold.length > 0) {
    return bold;
  }

  try {
    const image = await renderDiagram({ canvas: "landscape", diagram, language, scene });

    const colors = [
      ...(await findColorProblems({ image, mainColor, palette: PALETTE })),
      ...findRoleProblems({ palette: PALETTE, roles, shapes: diagram.shapes }),
    ];

    const { data } = await checkLessonImage({
      alt,
      image: { data: image, mediaType: "image/png" },
      language,
      scene,
    });

    return data.passed ? colors : [...colors, "rejected by the picture check", ...data.problems];
  } catch (error) {
    if (error instanceof DiagramFlawError) {
      return [error.message];
    }

    throw error;
  }
}

async function generate({
  model,
  reasoning,
  regularTexts,
  useFallback,
  ...input
}: LessonDiagramInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const { data, ...run } = await generateLessonDiagram({
    ...input,
    analytics: SHARED_LIBRARY_IMAGE,
    model,
    palette: PALETTE,
    reasoning,
    useFallback,
  });

  const problems = await findProblems({ ...input, diagram: data, regularTexts });
  return { ...run, data: { plan: data.plan, problems, shapes: data.shapes } };
}

const scoreDiagram: TaskScorer = ({ output }) => {
  const { problems } = JSON.parse(output) as LessonDiagramOutput;

  return {
    ...createFixedScore({
      conclusion: problems.join(" ") || "None",
      score: problems.length === 0 ? USABLE_SCORE : REJECTED_SCORE,
    }),
    classification: {
      expected: "usable",
      predicted: problems.length === 0 ? "usable" : "rejected",
    },
  };
};

export const lessonDiagramTask: Task<LessonDiagramInput, LessonDiagramOutput> = {
  description: "Calculate and draw one exact lesson diagram from a structured scene",
  generate,
  id: TASK_ID,
  name: "Lesson diagram",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner counts, measures and follows what it shows",
    reason: "A mark in the wrong place teaches something false",
    waits: "A learner may be on the screen while it's drawn",
  },
  score: scoreDiagram,
  testCases: TEST_CASES,
};
