/**
 * What someone who can hold a simple conversation already says. The writer of an A2 lesson and its
 * reviewer read the same list.
 */
const BASICS =
  "hello, goodbye, please, thanks and sorry; names, family, days, times, numbers, today, tonight and tomorrow; everyday food and drink, places and things; I, you, we, this, here, now, very, also, and, but and with; question words; and to be, have, want, like, can, have to, go, come and do in the present";

export function fillLanguageBasics(template: string): string {
  return template.replaceAll("{{BASICS}}", BASICS);
}
