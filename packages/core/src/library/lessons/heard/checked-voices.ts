/**
 * The languages whose voice somebody listened to, line by line, on a whole lesson for children who don't read
 * yet, and found right: its sounds, its numbers, its pace. A child can't tell a wrong word from a right one, so
 * nothing is written for this age in a language that isn't here. Add one only after listening.
 */
const CHECKED_VOICES: readonly string[] = [];

export function isVoiceChecked(language: string): boolean {
  return CHECKED_VOICES.includes(language);
}
