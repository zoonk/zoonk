import {
  type SilentLevelTestPassage,
  listSilentLevelTestPassages,
} from "@zoonk/core/language/level-test/prepare-level-test-audio";
import {
  type SilentAudio,
  listSilentAudio,
  voiceSilentAudio,
} from "@zoonk/core/library/language/silent-audio";

export async function listSilentAudioStep(): Promise<SilentAudio[]> {
  "use step";

  return listSilentAudio();
}

export async function listSilentLevelTestPassagesStep(): Promise<SilentLevelTestPassage[]> {
  "use step";

  return listSilentLevelTestPassages();
}

export async function voiceSilentAudioStep(item: SilentAudio): Promise<void> {
  "use step";

  await voiceSilentAudio(item);
}
