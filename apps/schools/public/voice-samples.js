/* Hands a page the microphone's own samples. They stay in the page's memory. */
class VoiceSamples extends AudioWorkletProcessor {
  process([input]) {
    const [channel] = input;

    if (channel) {
      this.port.postMessage(channel.slice());
    }

    return true;
  }
}

registerProcessor("voice-samples", VoiceSamples);
