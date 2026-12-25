import { randomUUID } from "node:crypto";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { vi } from "vitest";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { TEST_IMAGE, imageProvenance, passedCheck, sceneFor } from "./image-results";

/** Every picture is drawn, passes its check and is stored. Stubs `fetch`, so unstub it after. */
export function mockPictureModels(): void {
  vi.mocked(generateImageScene).mockImplementation(async ({ request }) =>
    taskResult(sceneFor(request)),
  );

  vi.mocked(generateLessonImage).mockResolvedValue({
    data: { image: { base64: "", mediaType: "image/webp", uint8Array: TEST_IMAGE } },
    prompt: "test prompt",
    provenance: imageProvenance,
  });

  vi.mocked(checkLessonImage).mockResolvedValue(taskResult(passedCheck.data));

  vi.mocked(uploadImage).mockImplementation(({ fileName }) =>
    Promise.resolve({ data: `https://blob.test/${fileName}-${randomUUID()}`, error: null }),
  );

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
  );
}
