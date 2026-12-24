import {
  type TappedCallAudio,
  holdCallAudio,
  openCallAudio,
} from "@zoonk/learn/live-call/use-call-microphone";

/** No start takes this long. */
const LONGEST_START_MS = 20_000;

/** The microphone the press on "Start call" opened, until the call's own page takes it. */
const held: { audio: TappedCallAudio | null } = { audio: null };

/**
 * Call it in a press: Safari on iPhone asks for the microphone only during one. Without a microphone the call's
 * page says what to do.
 */
export async function holdMicrophone(): Promise<void> {
  held.audio?.release();
  const audio = await openCallAudio();
  const holding = typeof audio === "string" ? null : holdCallAudio(audio);
  held.audio = holding;

  // A start that failed or a page left meanwhile never leaves it listening. Once taken, this does nothing.
  setTimeout(() => holding?.release(), LONGEST_START_MS);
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
