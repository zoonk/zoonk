import { storeSharedSpeechClip } from "@zoonk/core/audio/shared-speech-clips";

export async function storeSharedSpeechClipStep(
  input: Parameters<typeof storeSharedSpeechClip>[0],
): Promise<void> {
  "use step";

  await storeSharedSpeechClip(input);
}
