import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type CountedThings } from "@zoonk/ai/tasks/images/counted-things";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { type ImageBoard, type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import { generateLessonDiagram } from "@zoonk/ai/tasks/images/lesson-diagram";
import { type LessonImageParams, generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { safeAsync } from "@zoonk/utils/error";
import { logInfo } from "@zoonk/utils/logger";
import { isNearSolidImage } from "../../../images/image-quality";
import { type LibraryProvenance } from "../../_utils/library-rows";
import { readIconFiles } from "../../icons/icon-pictures";
import { DiagramFlawError } from "./diagram-shapes";
import { renderBoard } from "./render-board";
import { renderCounted } from "./render-counted";
import { renderDiagram } from "./render-diagram";

type ImageAnalytics = LessonImageParams["analytics"];

export type DrawnImage = { image: Uint8Array; provenance: LibraryProvenance };

type ImageReview = { usable: boolean; problems: string[] };

/** Our own code draws it, so no model or prompt is behind it. */
const BOARD_MODEL = "zoonk/board";
const BOARD_VERSION = "board-v1";
const COUNTED_MODEL = "zoonk/counted";
const COUNTED_VERSION = "counted-v1";
const BLANK_FRAME = "the image was a blank frame";

export async function isBlank(image: Uint8Array): Promise<boolean> {
  const { data: blank, error } = await isNearSolidImage({ image: Buffer.from(image) });

  if (error) {
    throw error;
  }

  return blank;
}

export async function reviewImage({
  alt,
  analytics,
  image,
  language,
  scene,
  serviceTier,
}: {
  alt?: string | null;
  analytics?: ImageAnalytics;
  image: { data: Uint8Array; mediaType: string };
  language: string;
  scene: ImageScene;
  serviceTier?: ServiceTier;
}): Promise<ImageReview> {
  if (await isBlank(image.data)) {
    return { problems: [BLANK_FRAME], usable: false };
  }

  const { data: verdict } = await checkLessonImage({
    alt,
    analytics,
    image,
    language,
    scene,
    serviceTier,
  });

  if (!verdict.passed) {
    logInfo("[images] Generated image failed its check", {
      labels: scene.labels.map((label) => label.text),
      problems: verdict.problems,
      scene,
    });
  }

  return { problems: verdict.problems, usable: verdict.passed };
}

type DrawImageInput = Omit<LessonImageParams, "model" | "quality"> & { alt?: string | null };

/** Nothing is generated: the same board always gives the same picture. */
async function drawBoard({
  accent,
  board,
}: {
  accent: string;
  board: ImageBoard;
}): Promise<DrawnImage> {
  const looks = new Set(board.rows.flat().flatMap(({ thing }) => thing ?? []));
  const icons = await readIconFiles([...looks]);

  return {
    image: await renderBoard({ accent, board, icons }),
    provenance: {
      generatedAt: new Date(),
      model: BOARD_MODEL,
      promptVersion: BOARD_VERSION,
      runId: BOARD_MODEL,
    },
  };
}

async function drawCounted({
  canvas,
  counted,
}: {
  canvas: ImageCanvas;
  counted: CountedThings;
}): Promise<DrawnImage> {
  const icon = (await readIconFiles([counted.look])).get(counted.look);

  if (!icon) {
    throw new Error(`No icon is drawn yet for ${counted.look}.`);
  }

  return {
    image: await renderCounted({ canvas, groups: counted.groups, icon }),
    provenance: {
      generatedAt: new Date(),
      model: COUNTED_MODEL,
      promptVersion: COUNTED_VERSION,
      runId: COUNTED_MODEL,
    },
  };
}

async function drawScene({ alt, ...input }: DrawImageInput): Promise<DrawnImage> {
  if (input.scene.board) {
    return drawBoard({ accent: input.palette.accent, board: input.scene.board });
  }

  if (input.scene.counted) {
    return drawCounted({ canvas: input.canvas ?? "landscape", counted: input.scene.counted });
  }

  if (input.scene.kind !== "diagram") {
    const { data, provenance } = await generateLessonImage(input);
    return { image: data.image.uint8Array, provenance };
  }

  const { canvas = "landscape", language, scene } = input;
  const { data: diagram, provenance } = await generateLessonDiagram({ alt, ...input });

  return { image: await renderDiagram({ canvas, diagram, language, scene }), provenance };
}

/** A drawing that can't be used says why, so the next one is drawn without that flaw. */
export async function drawImage(input: DrawImageInput): Promise<DrawnImage | { flaw: string }> {
  if (input.scene.kind === "standardSymbol") {
    return { flaw: "Standard symbols require approved art" };
  }

  const { data: drawn, error } = await safeAsync(() => drawScene(input));

  if (error && !(error instanceof DiagramFlawError)) {
    throw error;
  }

  if (drawn && !(await isBlank(drawn.image))) {
    return drawn;
  }

  const flaw = error?.message ?? BLANK_FRAME;
  logInfo("[images] Generated image can't be used", { flaw, scene: input.scene });
  return { flaw };
}
