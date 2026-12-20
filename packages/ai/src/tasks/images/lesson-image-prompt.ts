import { getLanguageName } from "@zoonk/utils/languages";
import { type ImageScene } from "./image-scene-schema";
import { type ImageCanvas, type ImagePalette } from "./image-style";
import styleBlock from "./image-style.prompt.md";

const LAYOUT_RULES: Record<ImageScene["layout"], string> = {
  comparison:
    "Two things compared side by side with a thin vertical divider between them: the focal object in the left half and the first supporting object in the right half, each drawn once, so what differs between them is easy to see.",
  sequence:
    "A before and an after (or a cause and its effect) side by side, linked by one thin dashed arrow pointing right.",
  single: "One object, one whole with its parts, or one small scene of one place, in the center.",
};

const CANVAS_RULES: Record<ImageCanvas, string> = {
  landscape: "Landscape canvas (3:2). Keep everything inside the canvas with comfortable margins.",
  square: "Square canvas (1:1). Keep everything inside the canvas with comfortable margins.",
};

function formatPalette(palette: ImagePalette): string {
  return `Soft colors: ${palette.colors.join(", ")}. Accent: ${palette.accent}.`;
}

function formatScene(scene: ImageScene): string {
  return [
    `- Composition: ${LAYOUT_RULES[scene.layout]}`,
    `- Focal object: ${scene.focalObject}`,
    scene.supportingObjects.length > 0 &&
      `- Supporting objects (small): ${scene.supportingObjects.join("; ")}`,
    scene.relation && `- How they relate: ${scene.relation}`,
    scene.motion && `- Motion (thin dashed lines): ${scene.motion}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Extra or misspelled words are the most common flaw in generated images. Images without labels
 * forbid text outright, so one image serves every language.
 */
function formatText({ language, scene }: { language: string; scene: ImageScene }): string {
  if (scene.labels.length === 0) {
    return "No text anywhere: no letters, words, numbers, captions, signs or symbols that read as text. Don't label any object, not even the ones the scene names.";
  }

  const labels = scene.labels.map((label) => `- "${label.text}" ${label.target}`);
  const count = scene.labels.length;

  return [
    `The image has exactly ${count} ${count === 1 ? "piece" : "pieces"} of text, written in ${getLanguageName({ targetLanguage: language, userLanguage: "en" })}, each once and spelled exactly as given:`,
    ...labels,
    "Nothing else is written anywhere. Don't label or name any other object, even the ones the scene describes, and add no titles or captions.",
    "A label that goes on an object is written on it, like a price on a tag, and one beside a legend swatch is written plainly beside it. Every other label is large, dark gray, in a clean sans-serif, on a small white rounded pill next to what it names, with a thin line pointing at it when needed.",
    "A flat thing made to be read (a poster, a sign, a page, a label) fills the canvas from top to bottom, and its smallest text is at least half as tall as its largest, so every line stays readable when the picture is shown small.",
    "A line ends on the part its label names. Where labeled parts touch or sit inside one another, its tip sits clearly on its own part, never on another labeled part: a line for a tooth's dentin ends in the dentin, not on the enamel around it.",
  ].join("\n");
}

function formatCorrections(corrections: readonly string[]): string | null {
  if (corrections.length === 0) {
    return null;
  }

  const problems = corrections.map((problem) => `- ${problem}`);
  return `# Fix\n\nThe last drawing of this scene was rejected for:\n${problems.join("\n")}\nDraw it again without these problems.`;
}

/** Kept apart so a safety retry rewrites only this part and the style never drifts. */
export function formatImageSceneInput({
  corrections = [],
  language,
  scene,
}: {
  corrections?: readonly string[];
  /** Ignored for scenes without labels. */
  language: string;
  scene: ImageScene;
}): string {
  return [
    `# Scene\n\nWhat to draw. These words describe the picture; they are never written in it.\n${formatScene(scene)}`,
    `# Text\n\n${formatText({ language, scene })}`,
    formatCorrections(corrections),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildLessonImagePrompt({
  canvas,
  palette,
  sceneInput,
}: {
  canvas: ImageCanvas;
  palette: ImagePalette;
  sceneInput: string;
}): string {
  return [
    styleBlock.trim(),
    `# Canvas\n\n${CANVAS_RULES[canvas]}`,
    `# Palette\n\n${formatPalette(palette)}`,
    sceneInput,
  ].join("\n\n");
}

/** Provenance hashes it, so any change shows as a new prompt version on later images. */
export const LESSON_IMAGE_TEMPLATE = [
  styleBlock,
  JSON.stringify(LAYOUT_RULES),
  JSON.stringify(CANVAS_RULES),
].join("\n");
