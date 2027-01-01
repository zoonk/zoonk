# Practice

Somebody at work practices a hard conversation with a made-up person, by chat, by phone or with a colleague. What makes it worth doing: trying wins, not trying doesn't, and nobody else learns how it went.

## Who decides what

- **Rules decide, models only read and speak.** A small model marks one line from its words ([mark-practice-line.prompt.md](../../../ai/src/tasks/practice/mark-practice-line.prompt.md)), `moveMood` in [mood.ts](mood.ts) turns the marks into a mood, a reason and an ending, and another model words it. A model never decides a mood, a yes or a goodbye, so the same words get the same answer whoever says them.
- **Who speaks is never sent the limit,** and gets what's hidden only once the rules open it. So she can't know why an offer fails: `misses` says what's wrong with it (the thing, the day, the cost, not being sure). Without it she makes a reason up, and somebody good fixes the wrong thing.
- **A yes needs an offer that fits, an answer to a doubt and, where `needsAsking` is on, a question.** Take one away and somebody wins with "it's fine", or by reciting everything on the page.
- **Their face is the mood, and only that.** A page gets the mood's name with each answer (`moodSchema` in [practice-person.ts](practice-person.ts)), never the reason, the limit or what they hide. In a chat it comes right before their words; on a call the page holds it until they speak, since our rules are done sooner. It says no more than their words do, and `fair-game.unit.test.ts` plays somebody who only follows it: without a question they never win.
- **Everybody made up has a look.** Ours are drawn by hand and named in the page (`person.face`). The writer says hair, glasses and a beard for a company's (`person.look`), and our code picks the rest from the name, never from where somebody is from. Whoever comes about the same thing next has neither, so they get a face of their own ([next-scene.ts](next-scene.ts)).

## Whose a practice is

- **A try** ([try-situation.ts](try-situation.ts)) is whoever writes a situation talking to it first. Its run names no situation, only `page.tryOf`, so no list, count, topic or work of the company's can have it. Read `tryOf` before you show or count a run with no situation.
- **With a colleague,** each person has a run of their own with no words in it, and [join-colleague.ts](join-colleague.ts) copies the first one's page to the second, on the other side. The code comes from the run's id and lives an hour, so nothing keeps it. Five wrong ones pause whoever types them for ten minutes ([code-tries.ts](_utils/code-tries.ts)). Each run holds the other's name only until it ends.
- **A hint** ([practice-hint.ts](practice-hint.ts)) is the first of the three goals still to do, only when they ask. Our rules pick it, so it needs no model. Whoever starts hard gets none.

**An edit never takes a practice away.** `page` is the one that passed its test, which people have. What somebody writes after that waits in `editedPage` until it passes too ([situations.ts](situations.ts)). So whoever reads a situation for people reads `page`, and whoever writes it reads `readWritten`. `ready` means a page passed: ask nothing else before giving one.

**Leaving is an ending.** A run nobody touched for a day closes by itself, on the day of its last line, and four lines count ([close-left-practice.ts](close-left-practice.ts)).

**Opening one and saying nothing isn't a time they practiced.** Starting the same thing again goes back to it, with the same person, and pays for nothing more ([find-unspoken.ts](_utils/find-unspoken.ts)). A call she picked up is one, since its minutes can't start over. Whatever counts the times before asks the same function, or a page names one person and the practice opens on another.

**Whatever calls a model in a run is claimed first,** in a write under `lockRun`, and only one request has it: marks, the answer (`answering`) and the review (`reviewClaimedAt`). The same line sent again waits for the first try and gets what it made, or takes it over once that one failed or is lost ([when-free.ts](_utils/when-free.ts)), so nobody whose connection blinked is told to try once more. The money is set aside once for a whole run, so nothing else stops a line sent a hundred times.

## By phone

She answers at once, and our rules hold the doors. Waiting for the marks first doubles the time to her first word.

- **The voice starts by itself,** in the mood the line before left her in ([speak-on-call.prompt.md](../../../ai/src/tasks/practice/speak-on-call.prompt.md)). It never holds what she hides or her limit, so it can't let them out. The same small model as in the chat marks the line meanwhile, and nothing quicker may: every quicker one tried was unfair to kind people who trip over their words.
- **A goodbye, any question and anything after an offer are doors** ([call/doors.ts](call/doors.ts)). When one opens, the chat's writer says what comes next, and she goes on with it. With an offer on the table that's every line: now and then the voice starts with a small yes of its own ("tá", "alright"), and left alone it stood as an answer our rules never gave. The writer can't see what she started with, so its first words show it isn't a yes.
- **Somebody who stops to think is still in the same sentence.** She waits through most pauses. When they go on before she was heard for 0.7 s, or their words come late, `goesOn` sends the whole sentence again and it takes the first half's place, even one still being marked ([claim-line.ts](claim-line.ts)). Weighed apart, half an offer doesn't fit and each half costs a turn.
- **It's the same GPT-Live as zoonk.com's language calls,** with the same provider, session and wire. What only a practice needs is in [gpt-live-lines.ts](../../../learn/src/live-call/gpt-live-lines.ts): when a line is over and what she answered so far.
- **She thinks out loud while our server decides,** for three or four seconds, since the wait can't go away: their last words reach the browser a second late, the marks take 1 to 3 s, and the voice needs over a second to say what it's given. A line is one request. While it's marked, our writer writes the one or two answers our rules will most likely want ([call/likely-turns.ts](call/likely-turns.ts)). The rules pick one of them or have another written, and one they didn't pick never leaves the server. That costs about twice the writing, and it's most of what a call costs beyond the voice.
- **Known weakness:** she can still go quiet in the middle of her sentence. The longest quiet comes from a server that has just started, on a line whose answer wasn't written ahead. The page wakes that server twice before the first line ([use-woken-lines.ts](../../../../apps/teams/src/components/practice/use-woken-lines.ts)), and a first line can still meet another. A quicker marker was unfair to kind people, so measure that before you change it.
- **What our writer hands her goes with one line.** Once the person has gone on it's dropped, never said over them or behind their next line. Only a goodbye or a yes waits and is always said.
- **What the browser sends about a call is a claim.** The person's line is marked like a typed one, for the live connection alone, and hers is only kept as words. A line sent again is marked and written once.
- **A call nobody is on ends by itself** in under a minute, for any call of ours ([watch-live-call.ts](../live-calls/watch-live-call.ts)), and is paid to when somebody was last on it. OpenAI bills a phone that vanished for about 29 seconds more, so the company does pay for those.
- **A call goes on from our own saved lines** after a drop, never from what the browser remembers.
- **Its money is the practice's.** What was set aside when it started pays for every connection, so nothing the company turns off cuts it, and the hold ends with the practice.
- **A call is charged and billed by the second,** so a changed browser can't make it cost more, and it sends only the messages our server lists when the call starts. There's no monthly limit of ours at OpenAI on purpose: once reached, it would stop every company's calls.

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
