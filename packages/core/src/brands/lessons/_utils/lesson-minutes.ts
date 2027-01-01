/** Reading a step, doing it in another window and coming back. */
const SECONDS_A_SCREEN = 40;
const SECONDS = 60;
/** Past this, a minute more or less is nothing anyone plans by. */
const TO_THE_MINUTE = 10;
const ROUND = 5;

/** About how long someone takes to do lessons of so many screens, never less than a minute. */
export function toMinutes(screens: number): number {
  const minutes = Math.max(1, Math.round((screens * SECONDS_A_SCREEN) / SECONDS));
  return minutes > TO_THE_MINUTE ? Math.round(minutes / ROUND) * ROUND : minutes;
}
