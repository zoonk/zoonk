import {
  type SilentAudio,
  type SilentRow,
  findSilentAudio,
  listSilentAudio,
  recordUnvoiceableAudio,
  saveSilentAudio,
} from "@zoonk/core/library/language/silent-audio";

export async function listSilentAudioStep(): Promise<SilentAudio[]> {
  "use step";

  return listSilentAudio();
}

export async function findSilentAudioStep(
  input: Parameters<typeof findSilentAudio>[0],
): Promise<SilentRow | null> {
  "use step";

  return findSilentAudio(input);
}

export async function saveSilentAudioStep(input: Parameters<typeof saveSilentAudio>[0]) {
  "use step";

  await saveSilentAudio(input);
}

export async function recordUnvoiceableAudioStep(row: SilentRow): Promise<void> {
  "use step";

  await recordUnvoiceableAudio(row);
}
