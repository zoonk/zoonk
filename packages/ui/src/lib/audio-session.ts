/** Safari's own API: TypeScript has no types for it, and no other browser has it yet. */
type AudioSessionNavigator = Navigator & { audioSession?: { type: "auto" | "playback" } };

const holds = { microphone: 0, playback: 0 };

function update() {
  const { audioSession }: AudioSessionNavigator = navigator;

  if (audioSession) {
    audioSession.type = holds.playback > 0 && holds.microphone === 0 ? "playback" : "auto";
  }
}

function hold(use: keyof typeof holds): () => void {
  holds[use] += 1;
  update();
  let released = false;

  return () => {
    if (!released) {
      released = true;
      holds[use] -= 1;
      update();
    }
  };
}

/**
 * An iPhone's silent switch mutes Web Audio unless the page asks to play. Asking also pauses the
 * learner's music, so only a sound they asked for holds it. Call the returned function to let go.
 */
export function holdPlayback(): () => void {
  return hold("playback");
}

/** Call it before `getUserMedia`: Safari refuses the microphone to a page that asked to play. */
export function holdMicrophone(): () => void {
  return hold("microphone");
}

/** True from a press on Record until the microphone closes, so nothing speaks into it. */
export function isMicrophoneHeld(): boolean {
  return holds.microphone > 0;
}
