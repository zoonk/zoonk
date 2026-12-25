import { randomUUID } from "node:crypto";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";
import { TEST_IMAGE, drawnImage, passedCheck, sceneFor } from "./image-results";

export function mockImageUploads(): void {
  vi.mocked(uploadImage).mockImplementation(({ fileName }) =>
    Promise.resolve({ data: `https://blob.test/${fileName}-${randomUUID()}`, error: null }),
  );
}

/** Stubs `fetch`, so unstub it after. */
export function serveStoredPictures(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
  );
}

/** Every picture is drawn, passes its check and is stored. Stubs `fetch`, so unstub it after. */
export function mockPictureModels(): void {
  vi.mocked(generateImageScene).mockImplementation(async ({ request }) =>
    taskResult(sceneFor(request)),
  );

  vi.mocked(generateLessonImage).mockResolvedValue(drawnImage());

  vi.mocked(checkLessonImage).mockResolvedValue(taskResult(passedCheck.data));

  mockImageUploads();

  serveStoredPictures();
}
