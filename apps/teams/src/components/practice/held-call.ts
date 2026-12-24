import {
  type TappedCallAudio,
  holdCallAudio,
  openCallAudio,
} from "@zoonk/learn/live-call/use-call-microphone";

/** The microphone the press on "Start call" opened, until the call's own page takes it. */
const held: { audio: TappedCallAudio | null } = { audio: null };

/**
 * Call it in a press: Safari on iPhone asks for the microphone only during one. Without a microphone the call's
 * page says what to do.
 */
export async function holdMicrophone(): Promise<void> {
  held.audio?.release();
  const audio = await openCallAudio();
  held.audio = typeof audio === "string" ? null : holdCallAudio(audio);
}

export function releaseMicrophone(): void {
  held.audio?.release();
  held.audio = null;
}

/** For the call's page as it first draws, which React may do twice in a row. */
export function takeMicrophone(): TappedCallAudio | null {
  const { audio } = held;

  queueMicrotask(() => {
    held.audio = null;
  });

  return audio;
}
