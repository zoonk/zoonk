import "server-only";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import { type LessonDiagram, getCanvasSize } from "@zoonk/ai/tasks/images/lesson-diagram";
import sharp from "sharp";
import { loadBundledFonts } from "../../../images/text-fonts";
import { assertWrittenOnTheirShapes } from "./diagram-label-room";
import { DiagramFlawError, readDiagramShapes } from "./diagram-shapes";
import {
  type DiagramLabel,
  type PlacedLabel,
  assertSceneLabels,
  drawLabel,
  drawPointer,
  overlaps,
  placeLabel,
} from "./picture-labels";

function assertApart(labels: readonly PlacedLabel[]): void {
  const clash = labels.flatMap((first, index) =>
    labels
      .slice(index + 1)
      .filter((second) => overlaps(first.box, second.box))
      .map((second) => `"${first.text}" and "${second.text}"`),
  );

  if (clash.length > 0) {
    throw new DiagramFlawError(`its labels cover each other: ${clash.join("; ")}`);
  }
}

function assertPointersInside({
  canvas,
  labels,
}: {
  canvas: { height: number; width: number };
  labels: readonly DiagramLabel[];
}): void {
  const lost = labels.filter(
    ({ pointTo }) =>
      pointTo &&
      (pointTo.x < 0 || pointTo.y < 0 || pointTo.x > canvas.width || pointTo.y > canvas.height),
  );

  if (lost.length > 0) {
    const names = lost.map(({ text }) => `"${text}"`).join(", ");
    throw new DiagramFlawError(`the pointers of ${names} end outside the canvas`);
  }
}

/**
 * Turns a calculated drawing into the same kind of picture an image model returns. Throws a
 * `DiagramFlawError` on a drawing it can't trust.
 */
export async function renderDiagram({
  canvas,
  diagram,
  language,
  scene,
}: {
  canvas: ImageCanvas;
  diagram: LessonDiagram;
  language: string;
  scene: ImageScene;
}): Promise<Uint8Array> {
  loadBundledFonts();
  assertSceneLabels({ labels: diagram.labels, scene });

  const size = getCanvasSize(canvas);
  assertPointersInside({ canvas: size, labels: diagram.labels });
  const shapes = readDiagramShapes(diagram.shapes);

  const labels = await Promise.all(
    diagram.labels.map((label) =>
      placeLabel({
        canvas: size,
        // Its line starts behind the label, so one that points at a part sits on a pill.
        label: label.pointTo ? { ...label, style: "pill" } : label,
      }),
    ),
  );

  assertApart(labels);
  await assertWrittenOnTheirShapes({ canvas: size, labels, shapes });

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size.width)}" height="${String(size.height)}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    shapes,
    ...labels.map((label) => drawPointer({ end: "dot", label })),
    ...labels.map((label) => drawLabel({ label, language })),
    "</svg>",
  ].join("");

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
