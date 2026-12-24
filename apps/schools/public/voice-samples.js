/* oxlint-disable import/unambiguous -- A browser loads it by address, as a worklet and never as a module. */
/** Hands a page the microphone's own samples. They stay in the page's memory. */
class VoiceSamples extends AudioWorkletProcessor {
  process([input]) {
    const [channel] = input;

    if (channel) {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A worklet's port has no origin to name.
      this.port.postMessage(new Float32Array(channel));
    }

    return true;
  }
}

registerProcessor("voice-samples", VoiceSamples);
