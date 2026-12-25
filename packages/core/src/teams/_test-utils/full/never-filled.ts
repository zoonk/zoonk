/** What a read of the made-up company can't show, by its place in the answer, and why. */
export const NEVER_FILLED: Partial<Record<string, Readonly<Record<string, string>>>> = {
  seeLawChange: {
    "changes[].duties[].done.by": "No duty that's new in a law can be ticked before its day",
    "changes[].duties[].done.how": "No duty that's new in a law can be ticked before its day",
    "changes[].duties[].done.on": "No duty that's new in a law can be ticked before its day",
    "changes[].hearBy": "No law on our list asks for notice of a change its lessons have",
  },
  seeMyCourses: { "open[].dueOn": "Nobody was given it, so it has no day" },
  seeProposal: {
    batchId: "Lessons an AI sent, which proposals.test.ts reads",
    "parts[].fixId": "Lessons an AI sent, which proposals.test.ts reads",
    "parts[].place": "Lessons an AI sent, which proposals.test.ts reads",
    "path.rows[].thing.who.personId": "An AI can't name anybody in a month",
    "path.rows[].whoName": "An AI can't name anybody in a month",
  },
  seeToday: {
    "month.open[].chapter": "Only one of Zoonk's whole courses has chapters",
    "month.open[].language": "A month opens courses and practice, never a language",
    "month.open[].waitsForPerson": "A month opens courses and practice, which nobody checks",
    "month.open[].words": "A month opens courses and practice, which have a title",
    "open[].chapter": "Only one of Zoonk's whole courses has chapters",
  },
  seeTraining: {
    "editions[].untold[]": "A rule lost in another language, which languages.test.ts reads",
    "official[].title": "Texts a model found, which left-out.test.ts reads",
    "official[].url": "Texts a model found, which left-out.test.ts reads",
  },
};
