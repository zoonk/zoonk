import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { type ContentFixMediaNeed, clipMediaKey } from "../../media-schema";
import { type ScreenMediaLink } from "./schema";

export function clipRequests({
  problems,
  organization,
  targetLanguage,
}: {
  organization: { slug: string } | null;
  problems: string[];
  targetLanguage: string | null;
}) {
  const media: ContentFixMediaNeed[] = [];
  const mediaLinks: ScreenMediaLink[] = [];

  function declareClip({
    model,
    text,
    id,
    create,
    reading,
    readingKey,
    path,
  }: {
    model: "Word" | "Sentence";
    text: string;
    id: string;
    create: boolean;
    reading?: WordReading;
    readingKey?: string;
    path: string;
  }) {
    if (!targetLanguage || !isTTSSupportedLanguage(targetLanguage) || !organization) {
      problems.push(
        `${path}: no recording can be generated for this lesson. Use a shared row with audio.`,
      );

      return;
    }

    const identity = { language: targetLanguage, model, ...(reading ? { reading } : {}), text };
    const key = clipMediaKey(identity);
    media.push({ ...identity, key, kind: "clip", orgSlug: organization.slug });

    mediaLinks.push({
      create,
      id,
      key,
      language: targetLanguage,
      ...(reading ? { readingKey } : {}),
      // Left out, not undefined: a stored fix is compared with the same one read back from JSON.
      ...(reading?.learnerLanguage ? { readingLanguage: reading.learnerLanguage } : {}),
      target: model === "Word" ? "word" : "sentence",
    });
  }

  return { declareClip, media, mediaLinks };
}
