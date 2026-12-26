import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { drawExamSpeakingPhoto } from "@zoonk/ai/tasks/language/exam-speaking-photo";
import { uploadOptimizedImage } from "../../../images/upload-optimized-image";
import { type SpeakingCard } from "../speaking-contract";

const PHOTO_FILE_NAME = "library/speaking/photo.webp";

export async function drawSpeakingPhoto({
  alt,
  analytics,
  scene,
}: {
  alt: string;
  analytics: AiGenerationContext;
  scene: string;
}): Promise<SpeakingCard["photos"][number]> {
  const { data } = await drawExamSpeakingPhoto({ analytics, scene });

  const url = await uploadOptimizedImage({
    fileName: PHOTO_FILE_NAME,
    image: data.image.uint8Array,
  });

  return { alt, url };
}
