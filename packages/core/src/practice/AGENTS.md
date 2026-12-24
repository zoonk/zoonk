# Practice

Somebody at work practices a hard conversation with a made-up person, by chat, by phone or with a colleague. What makes it worth doing: trying wins, not trying doesn't, and nobody else learns how it went.

## Who decides what

- **Rules decide, models only read and speak.** A small model marks one line from its words ([mark-practice-line.prompt.md](../../../ai/src/tasks/practice/mark-practice-line.prompt.md)), `moveMood` in [mood.ts](mood.ts) turns the marks into a mood, a reason and an ending, and another model words it. A model never decides a mood, a yes or a goodbye, so the same words get the same answer whoever says them.
- **Who speaks is never sent the limit,** and gets what's hidden only once the rules open it. So she can't know why an offer fails: `misses` says what's wrong with it (the thing, the day, the cost, not being sure). Without it she makes a reason up, and somebody good fixes the wrong thing.
- **A yes needs an offer that fits, an answer to a doubt and, where `needsAsking` is on, a question.** Take one away and somebody wins with "it's fine", or by reciting everything on the page.

## What a mark means

- `asked` finds something out about the other person. A choice between two offers isn't a question.
- `offered` puts something new on the table. Answering a doubt about an offer keeps it there and isn't a new one.
- `fits` is about everything on the table after the line, not the line alone.
- `answered` needs something real. "Trust me" isn't an answer.
- `danger` is the one mark where a doubt counts as a yes.

## Writing a situation

For a ready one ([ready/](ready)) and for the prompt that writes the company's:

- "You" is whoever practices, in every field. The other person is "she" or "he", and only `opening` is in their voice.
- Each secret needs a **different** part of the offer. Three reasons with one answer are one secret.
- With only the story and the offer, somebody good can get a yes from each secret. Every day, price and promise `limit` needs is in `offer`, the same one: "the 7th" in one and "by the 8th" in the other can't be won.
- `worse` holds things whoever practices could say, never the other person, and nothing about repeating: holding a fair no takes saying it again.
- `needsAsking` is off only where the right answer is the same for everybody, such as a no to a stranger. Then no goal is about asking.

## Changing any of it

Code checks pass situations and lines that are bad, so read what comes out. After a change to a prompt or a rule:

1. `fair-game.unit.test.ts` plays thousands of conversations from lines a real model marked. It knows only the kinds of line in the bank (`mark-practice-line/bank.ts` in `apps/evals`), so a new way to cheat is a new line there first, then in `_test-utils/marked-lines.ts`. `heard-lines.ts` holds what real chats said: add to it after more of them.
2. A few whole chats with the real models, read by a person. Every unfair refusal and the way to win without asking were found there, and by nothing else. Read the first two situations before paying for more: their faults are usually everybody's.
