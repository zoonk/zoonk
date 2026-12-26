import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { vi } from "vitest";
import { TEST_IMAGE, imageProvenance } from "../../images/_test-utils/image-results";

type MapCheck = Awaited<ReturnType<typeof checkMindMapImage>>;

export const drawnPicture = {
  data: { image: TEST_IMAGE, mediaType: "image/webp" },
  prompt: "",
  provenance: imageProvenance,
};

/** Answers each check in turn and records the picture the map showed while it ran. */
export function answerChecks(
  readMap: () => Promise<{ imageUrl: string | null }>,
  answers: (Error | MapCheck)[],
): (string | null)[] {
  const shown: (string | null)[] = [];

  vi.mocked(checkMindMapImage).mockImplementation(async () => {
    const { imageUrl } = await readMap();
    const answer = answers[shown.length];

    shown.push(imageUrl);

    if (!answer || answer instanceof Error) {
      throw answer ?? new Error("Unexpected check");
    }

    return answer;
  });

  return shown;
}
