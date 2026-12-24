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
 * Who the voice on a call is. It never holds what the other person hides or their limit, so it can't
 * let them out, and it stays the same all call: the sound so far is then read from the cache.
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

/** The first thing they say, word for word as the situation has it. */
export function getOpeningNote({ mood, words }: { mood: PracticeMoodName; words: string }): string {
  return toNote(
    mood,
    `The call has just started and nobody spoke yet. Say exactly this, and nothing else: ${JSON.stringify(words)}`,
  );
}

/** A call that dropped, or goes on from a moment: what was said until then. */
export function getBackNote({ mood, said }: { mood: PracticeMoodName; said: string }): string {
  return toNote(
    mood,
    `You were talking already. What was said until now:\n${said}\n\nSay your last line again, in a few words, so they can go on from it.`,
  );
}

/** The mood our rules left them in, for whatever the person says next. */
export function getMoodNote(mood: PracticeMoodName): string {
  return toNote(mood, "They're about to speak. Nothing is decided yet.");
}

/** What our rules let them say now, right behind the words they started with. */
export function getDoorNote({ mood, words }: { mood: PracticeMoodName; words: string }): string {
  return toNote(
    mood,
    `Go on from your last words in the same breath. Say exactly this, every word of it to the end, however long, and nothing else: ${JSON.stringify(words)}`,
  );
}

/** Before a reply the person typed, which goes as a string after it. */
export const TYPED_REPLY_NOTE =
  "NOTE\n\nThey typed this on the call instead of saying it. Answer it as if you'd heard it: ";

export const CHECK_IN_NOTE =
  "NOTE\n\nNobody has said anything for a while. Ask in a few words if they're still there.";

export const TIME_IS_UP_NOTE =
  "NOTE\n\nYou have to go. Say so in a few words, that this isn't settled, and goodbye.";
