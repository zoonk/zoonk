import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type LessonDiagram, generateLessonDiagram } from "@zoonk/ai/tasks/images/lesson-diagram";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { generateLessonMap } from "@zoonk/ai/tasks/images/lesson-map";
import { checkLessonMap } from "@zoonk/ai/tasks/images/lesson-map-check";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import sharp from "sharp";
import { vi } from "vitest";

export const TEST_IMAGE_WIDTH = 48;
export const TEST_IMAGE_HEIGHT = 32;

export function drawTestImage(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TEST_IMAGE_WIDTH}" height="${TEST_IMAGE_HEIGHT}">
    <rect width="100%" height="100%" fill="#f7f7f9"/>
    <circle cx="24" cy="16" r="10" fill="#8b93f8"/>
    <rect x="4" y="4" width="8" height="8" fill="#f05d5e"/>
  </svg>`;

  return sharp(Buffer.from(svg)).webp().toBuffer();
}

export function drawBlankImage(): Promise<Buffer> {
  return sharp({
    create: {
      background: "#ffffff",
      channels: 3,
      height: TEST_IMAGE_HEIGHT,
      width: TEST_IMAGE_WIDTH,
    },
  })
    .webp()
    .toBuffer();
}

export function testScene(overrides?: Partial<ImageScene>): ImageScene {
  return {
    focalObject: "a price tag showing $80 crossed out",
    labels: [],
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: [],
    ...overrides,
  };
}

const testImageProvenance = {
  costUsd: 0.01,
  generatedAt: "2026-09-26T12:00:00.000Z",
  latencyMs: 1000,
  model: "openai/gpt-image-2.5-flare",
  promptVersion: "style-v1-test",
  provider: "openai",
  requestedModel: "openai/gpt-image-2.5-flare",
  runId: "test-image-run",
  usage: {},
};

export function mockImageScene(scene: ImageScene) {
  return vi.mocked(generateImageScene).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the scene.
    { data: scene } as Awaited<ReturnType<typeof generateImageScene>>,
  );
}

type DrawnImageResult = Awaited<ReturnType<typeof generateLessonImage>>;
type CheckResult = Awaited<ReturnType<typeof checkLessonImage>>;

function drawnImage(image: Buffer): DrawnImageResult {
  const result = {
    data: { image: { mediaType: "image/webp", uint8Array: new Uint8Array(image) } },
    prompt: "test prompt",
    provenance: testImageProvenance,
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the image bytes, their type and the provenance.
  return result as unknown as DrawnImageResult;
}

export function mockDrawnImages(images: readonly Buffer[]) {
  const mock = vi.mocked(generateLessonImage);
  images.forEach((image) => mock.mockResolvedValueOnce(drawnImage(image)));
  return mock;
}

/** A number line with one point, labeled −3. */
export function testDiagram(overrides?: Partial<LessonDiagram>): LessonDiagram {
  return {
    labels: [
      {
        align: "center",
        color: "dark",
        pointTo: null,
        size: "medium",
        style: "pill",
        text: "−3",
        weight: "bold",
        x: 400,
        y: 640,
      },
    ],
    plan: "One unit is 120.",
    shapes: `<line x1="160" y1="512" x2="1376" y2="512" stroke="#64748b" stroke-width="6"/><circle cx="400" cy="512" r="24" fill="#fbbf24"/>`,
    ...overrides,
  };
}

export function mockDiagrams(diagrams: readonly LessonDiagram[]) {
  const mock = vi.mocked(generateLessonDiagram);

  diagrams.forEach((data) =>
    mock.mockResolvedValueOnce(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the drawing and the provenance.
      { data, provenance: testImageProvenance } as unknown as Awaited<
        ReturnType<typeof generateLessonDiagram>
      >,
    ),
  );

  return mock;
}

/** Inland Latvia, colored. */
export const TEST_MAP: LessonMap = {
  areas: [{ codes: ["LV"], color: "highlight" }],
  everyCountry: false,
  inset: null,
  labels: [],
  marks: [],
  rivers: false,
  routes: [],
  view: { east: 27, north: 57.6, south: 56, west: 23.8 },
};

export function mockLessonMap(map: LessonMap) {
  return vi.mocked(generateLessonMap).mockResolvedValueOnce(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the map and the provenance.
    { data: map, provenance: testImageProvenance } as unknown as Awaited<
      ReturnType<typeof generateLessonMap>
    >,
  );
}

export function mockMapCheck(problems: string[]) {
  return vi.mocked(checkLessonMap).mockResolvedValueOnce(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the verdict.
    { data: { passed: problems.length === 0, problems } } as Awaited<
      ReturnType<typeof checkLessonMap>
    >,
  );
}

/** Holds every draw until all of them have started, so none of them finds another's picture. */
export function mockDrawnImagesAtOnce(images: readonly Buffer[]) {
  const mock = vi.mocked(generateLessonImage);
  const allStarted = Promise.withResolvers<null>();
  let started = 0;

  images.forEach((image) =>
    mock.mockImplementationOnce(async () => {
      started += 1;

      if (started === images.length) {
        allStarted.resolve(null);
      }

      await allStarted.promise;
      return drawnImage(image);
    }),
  );

  return mock;
}

function checkResult(passed: boolean): CheckResult {
  const result = {
    data: {
      matchesScene: passed,
      onStyle: true,
      passed,
      problems: passed ? [] : ["shows a different object"],
      textCorrect: true,
    },
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads only the verdict.
  return result as CheckResult;
}

export function mockImageChecks(verdicts: readonly boolean[]) {
  const mock = vi.mocked(checkLessonImage);
  verdicts.forEach((passed) => mock.mockResolvedValueOnce(checkResult(passed)));
  return mock;
}

export function resetImageModels(): void {
  vi.mocked(generateImageScene).mockReset();
  vi.mocked(generateLessonImage).mockReset();
  vi.mocked(checkLessonImage).mockReset();
}
