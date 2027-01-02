import "server-only";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { type PracticeSpeaker, describePerson } from "./practice-speaker";
import { type PracticeMoodName } from "./practice-turn";
import promptTemplate from "./speak-on-call.prompt.md";

const MOODS: Record<PracticeMoodName, string> = {
  angry: "angry: cutting. You've stopped being polite, and you still don't insult.",
  annoyed: "annoyed: short, you want this over with.",
  gone: "gone: you're leaving now.",
  leaving: "nearly gone: a few flat words. They can tell this is their last chance.",
  listening: "listening: willing to hear them out, and careful.",
  warm: "warm: glad they're helping. Still brief.",
};

export const SPEAK_ON_CALL_PROMPT_VERSION = getPromptVersion({ systemPrompt: promptTemplate });

/**
 * It never holds what the other person hides or their limit, so the voice can't let them out, and it stays
 * the same all call, so the sound so far is read from the cache.
 */
export function getCallInstructions({
  language,
  speaker,
}: {
  language: string;
  speaker: Omit<PracticeSpeaker, "hides">;
}): string {
  // oxlint-disable-next-line sort-keys -- The order they are read in: who comes before what happened.
  const person = formatUntrustedInput({
    YOU: describePerson(speaker),
    YOU_WANT: speaker.wants,
    WHAT_HAPPENED: speaker.story,
  });

  return fillPromptLanguages({ learnerLanguage: language, template: promptTemplate })
    .replace("{{PERSON}}", () => person)
    .trim();
}

function toNote(mood: PracticeMoodName, text: string): string {
  return `NOTE\n\nYour mood is ${MOODS[mood]}\n\n${text}`;
}

export function getOpeningNote({ mood, words }: { mood: PracticeMoodName; words: string }): string {
  return toNote(
    mood,
    `The call has just started. Say exactly this now, then pause and listen: <say>${words}</say>`,
  );
}

export function getBackNote({ mood, said }: { mood: PracticeMoodName; said: string }): string {
  return toNote(
    mood,
    `You were talking already. What was said until now:\n${said}\n\nSay your last line again, in a few words, so they can go on from it.`,
  );
}

export function getMoodNote(mood: PracticeMoodName): string {
  return toNote(mood, "They're about to speak. Nothing is decided yet.");
}

/**
 * Her mood and her words in one message. Measured (24 Dec 2026): all 25 said word for word, and one of 6 never
 * said when a note that nothing is decided came right behind.
 */
export function getDoorNote({ mood, words }: { mood: PracticeMoodName; words: string }): string {
  return `You have decided now. Your mood is ${MOODS[mood]} Read the following exactly, to the last word, without an introduction or explanation: <say>${words}</say> If the caller starts to speak while you are saying it, stop at once, in the middle of a word, and listen.`;
}

export const TYPED_REPLY_NOTE =
  "NOTE\n\nThey typed this on the call instead of saying it. Answer it as if you'd heard it: ";

export const CHECK_IN_NOTE =
  "NOTE\n\nNobody has said anything for a while. Ask in a few words if they're still there.";

export const TIME_IS_UP_NOTE =
  "NOTE\n\nYou have to go. Say so in a few words, that this isn't settled, and goodbye.";
