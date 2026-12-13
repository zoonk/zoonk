import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { readingKey } from "../../../../library/language/_utils/word-reading";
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
    path,
  }: {
    model: "Word" | "Sentence";
    text: string;
    id: string;
    create: boolean;
    reading?: WordReading;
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
      ...(reading
        ? {
            readingKey: readingKey({
              language: targetLanguage,
              readingIpa: reading.ipa,
              romanization: reading.romanization,
            }),
            readingLanguage: reading.learnerLanguage,
          }
        : {}),
      target: model === "Word" ? "word" : "sentence",
    });
  }

  return { declareClip, media, mediaLinks };
}
