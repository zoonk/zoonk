import { type ListeningSession } from "./listening-session";

const A4 = { hz: 440, midi: 69 };
const SEMITONES = 12;
const SECONDS = 1.1;
const FADE_SECONDS = 0.05;
const LOUDNESS = 0.4;
/** The speaker's own sound takes this long to leave the room. */
const RING_MS = 250;

/** Plays the note to match, with the listener paused so it never hears the app as the singer. */
export function playTone({ midi, session }: { midi: number; session: ListeningSession }) {
  const { context, listener } = session;
  const start = context.currentTime;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(A4.hz * 2 ** ((midi - A4.midi) / SEMITONES), start);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(LOUDNESS, start + FADE_SECONDS);
  gain.gain.setValueAtTime(LOUDNESS, start + SECONDS - FADE_SECONDS);
  gain.gain.linearRampToValueAtTime(0, start + SECONDS);
  tone.connect(gain).connect(context.destination);
  listener.pause();
  tone.addEventListener("ended", () => setTimeout(() => listener.resume(), RING_MS));
  tone.start(start);
  tone.stop(start + SECONDS);
}
