import {
  type SilentAudio,
  listSilentAudio,
  voiceSilentAudio,
} from "@zoonk/core/library/language/silent-audio";

export async function listSilentAudioStep(): Promise<SilentAudio[]> {
  "use step";

  return listSilentAudio();
}

export async function voiceSilentAudioStep(item: SilentAudio): Promise<void> {
  "use step";

  await voiceSilentAudio(item);
}
