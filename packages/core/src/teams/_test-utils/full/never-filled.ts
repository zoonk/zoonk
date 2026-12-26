/** What a read has a place for and can't answer, by that place, and why. */
export const NEVER_FILLED: Partial<Record<string, Readonly<Record<string, string>>>> = {
  seeLawChange: {
    "changes[].hearBy": "No change on our list is in the lessons of a law that asks for notice",
  },
  seeMyCourses: {
    "open[].dueOn": "Nobody was given it, so it has no day",
    "open[].waitsFor": "Nobody was given it, so nobody waits for any of it",
  },
  seeProposal: {
    "path.rows[].thing.who.personId": "An AI can't name anybody in a month",
    "path.rows[].whoName": "An AI can't name anybody in a month",
  },
  seeToday: {
    "month.open[].language": "A month opens courses and practice, never a language",
    "month.open[].waitsForPerson": "A month opens courses and practice, which nobody checks",
    "month.open[].words": "A month opens courses and practice, which have a title",
  },
};
