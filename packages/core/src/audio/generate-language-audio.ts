import {
  type LanguageAudioUsage,
  type SpeechProvenance,
  generateLanguageAudio as generateAudio,
} from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type SpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
import { type SafeReturn } from "@zoonk/utils/error";
import { type TTSVoice } from "@zoonk/utils/languages";
import { toSlug } from "@zoonk/utils/string";
import { uploadAudio } from "./upload-audio";

export async function generateLanguageAudio({
  language,
  model,
  orgSlug,
  text,
  usage,
  voice,
}: {
  language: string;
  model?: SpeechModelName;
  orgSlug?: string;
  text: string;
  usage?: LanguageAudioUsage;
  voice?: TTSVoice;
}): Promise<SafeReturn<{ provenance: SpeechProvenance; url: string }>> {
  const { data: audioResult, error: generateError } = await generateAudio({
    language,
    ...(model ? { model } : {}),
    text,
    ...(voice ? { voice } : {}),
    ...(usage ? { usage } : {}),
  });

  if (generateError) {
    return { data: null, error: generateError };
  }

  const slug = toSlug(text);
  const fileName = `audio/${orgSlug ?? "default"}/${slug}.${audioResult.format}`;

  const { data: url, error: uploadError } = await uploadAudio({
    audio: audioResult.audio,
    fileName,
  });

  if (uploadError) {
    return { data: null, error: uploadError };
  }

  return { data: { provenance: audioResult.provenance, url }, error: null };
}
