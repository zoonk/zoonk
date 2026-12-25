import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { taskResult } from "@zoonk/testing/task-result";

/** Has shapes, so the blank-frame check runs for real. */
export const TEST_IMAGE = new Uint8Array(
  Buffer.from(
    "UklGRogAAABXRUJQVlA4IHwAAACQAgCdASoQAAwAAUAmJbACdDBIyIT3QBnLPA4RAAD+93CMR3dn3SJPZUu7fZw0AxFnilKdKiIcuDDTD/Y9/+Z/6lYW1UFu4BVa9V2LgqxJHX6e42lH7eO2M9AHLK06ebWDHxVLNdkn58gdZeZlXJ4m51P8/zwZxJfCAAAA",
    "base64",
  ),
);

/** One flat color, so the blank-frame check rejects it. */
export const BLANK_IMAGE = new Uint8Array(
  Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoQAAwAAUAmJaQAA3AA/vz0AAA=", "base64"),
);

export const imageProvenance = {
  costUsd: 0.004,
  generatedAt: "2026-09-26T12:00:00.000Z",
  latencyMs: 1000,
  model: "openai/gpt-image-2.5-flare",
  promptVersion: "style-v1-test",
  provider: "openai",
  requestedModel: "openai/gpt-image-2.5-flare",
  runId: "test-image-run",
  usage: {},
};

/** A picture the image model drew, from the bytes it answered with. */
export function drawnImage(uint8Array = TEST_IMAGE) {
  return {
    data: { image: { base64: "", mediaType: "image/webp", uint8Array } },
    prompt: "test prompt",
    provenance: imageProvenance,
  };
}

export const passedCheck = taskResult({
  matchesScene: true,
  onStyle: true,
  passed: true,
  problems: [],
  textCorrect: true,
});

export function sceneFor(request: string): ImageScene {
  return {
    focalObject: `a drawing of ${request}`,
    labels: [],
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: [],
  };
}
