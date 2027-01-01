# Engineering posts

An engineering post tells other people who build software one thing we did or found, in a few plain lines: something we made faster, a trap and its fix, something an AI agent did, a prompt that worked, a feature or a game we're building. It goes out from the owner's personal accounts, where people don't care about Zoonk, so a developer who has never heard of us understands it on its own.

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## Find the point first

What happened to us is never the point. Before writing, finish this sentence for a developer who has never heard of us: "This is worth your time because…". The answer is a problem they have too and what solves it, a way of working they can copy, or something they'd like to see exist. To find it, ask why we did the work and what we do differently since. Without an answer there's no post.

The same work, as an event and as a point:

| What happened to us                                                | Why someone else reads it                                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| 94% of our Gradle cache entries are never used again after 2 days. | Running many AI agents in parallel keeps filling up our disk. One Gradle setting frees about 22 GB. |
| An AI agent got bored of our game after 2 minutes.                 | We're using an AI agent to find the boring parts of the game we're building.                        |
| A mission in our game proves the Earth is round with three sticks. | We're building a space game where you learn random things by playing.                               |

These have no point for others:

- what most developers already do or know, such as giving small icons a bigger tap area
- our own trouble ("our build ran for an hour until CI gave up"), or a bug that's really a library's

## What it says

**The first line is the point,** in one plain sentence, with the context a stranger lacks: what the thing is, that it isn't out yet. When we solved a problem, the problem comes before the fix, as someone would notice it: "the button spun for 25 seconds". When we made something better, it says what, by how much, as one number, and how:

> We made our Next.js builds on Vercel 13 seconds faster with one flag:

**We share, we don't teach.** The post says what helped us, never what others should do or that we know better: "this helps us catch UX problems tests miss", not "use an agent to…".

One part of a product never stands for all of it: say what the product is, then "in one mission, …".

**Then how, in two or three short lines:** what we did, clearly enough to copy, and the one fact that shows it works. An example has to work for someone who hasn't seen the product.

**It ends complete.** The reader knows what came of it: what changed, what we learned or what we do next, as a fact. An example or a slogan isn't an ending.

**It can't be read the wrong way.** When the fix goes against what people are told to do, say so in so many words, and say why it was right here. First make sure it was: a fix we may still undo waits.

**Between 200 and 280 characters, code aside,** in both languages. The [script](#where-it-goes) refuses more, or 400 with the code. Take out each sentence in turn and drop it if the post still works, never the point or the ending. These always go:

- what only we care about: the times in a log, the names of keys and screens, how long it took us to understand
- a value that isn't the point, the other results, the special cases
- a sentence that explains the one before it, a teaser

**The pictures hold the rest:** how it works, the other results, the same thing in a popular tool such as Tailwind, how to look for it, how to keep it from coming back. The text never describes them; only its code and its number appear in both. A number from a demo page built for the post never stands in for the gain in our app: it goes on a card.

**Say "our app"** and leave out Zoonk's name and what its learners gain. So nothing waits for a release: a merged fix can be posted today. Keep dollar amounts and billed counts out, as in [anything public](../../../guides/public-github.md).

## Where it goes

- **X in English and Threads in Portuguese,** never both languages on one. Not LinkedIn or Instagram.
- **One post on each, never a thread,** with every picture attached in the order the reader needs them. Both take up to 20.
- **Media that shows the point,** one for each step that has something to show: what happens, why, the fix, how to check. A picture is 8:7, a little wider than tall, screenshots included: X shows a post's pictures as a row and crops any wider than about 1.18:1, so a 16:9 one loses its sides. A video goes alone in its post and stays 16:9:
  - Something that moves, or that a person uses, such as a new feature: a silent clip of the real thing, 5 to 20 seconds, starting on the interesting moment ([capturing videos](../../zoonk-commit/references/capture.md)).
  - A small change on a screen: screenshots, before and after when there is a before, cropped to the part that matters.
  - A number: a chart from the [card tool](../../zoonk-video/references/numbers-cards.md).
  - A cause, a fix, a check or a prompt: a code card from the same tool.
- **Code goes in the text too,** with an empty line around a snippet. X shows no code formatting, so there it's set in Unicode's monospace letters (𝚕𝚒𝚔𝚎 𝚝𝚑𝚒𝚜): write the draft with Markdown backticks, a snippet in a fenced block, and `node .agents/skills/zoonk-social-post/x-code.mjs <draft>` prints the post, or says how far over the limit it is. Those letters don't run when pasted and a screen reader may skip them, so every snippet is also in a picture, with the plain code in its alt text. On Threads code stays plain: `--plain` checks the length and prints the draft without its backticks.
- **No link in the text,** to the repository, the pull request or zoonk.com. The pictures carry zoonk.com beside the logo.

## Prove it before you write it

A pull request, an earlier post and your memory of the work say where to look. They aren't proof, and a developer who tries a wrong tip says so in the replies.

- **Run the code the post shows,** exactly as it shows it, alone on the smallest page or script: with the problem, and with the fix. An example shortened from the real code often doesn't have the problem anymore.
- **Remove each thing you name as a cause** and check that the problem goes away. When it takes two things together, the post says both.
- **Count again what a command can count.** Take timings from the raw runs, not from a summary of them.
- **Check a menu, a setting or a version the reader is told to use** against the tool's current docs.

Keep the script beside the pictures, so the next person can run it.

**A draft is a finished post.** The owner may copy it from the chat, so show none that hasn't been run and has no pictures. A question such as "would this make a good post?" gets a yes or a no and the angle.

## The tone

The way you'd tell a colleague at the next desk:

> We're using an AI agent to find the boring parts of the game we're building.
>
> It writes down every moment it doesn't know what to do next: 6 in 27 minutes, mostly in places with nothing to do.
>
> Our tests only check if the game works, so this helps us catch UX problems they miss.

- **Short sentences with someone doing something:** "we were packing 396 MB into a cache no build could ever use".
- **Facts as they are.** No joke, drama, adjective or moral of ours, and no question to get replies.
- **Quote the agent, the log or the prompt word for word,** when the quote makes the point. A prompt people can copy goes in whole.
- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours or what few developers know.
- **Say "we" for what the team did.** "I" is for what the owner did.
- **Keep a number honest where it's said:** "up to", the input size, "stretched for the test". An estimate never reads as something that happened, and a warning in a README doesn't fix that, because the owner posts without opening it. The device, the runs and the method go in the card's footer.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.

> Estamos usando um agente de IA para achar as partes chatas do jogo que estamos criando.
>
> Ele anota quando não sabe o que fazer: 6 vezes em 27 minutos, a maioria em lugares sem nada para fazer.
>
> Os testes só veem se o jogo funciona. Assim achamos os problemas de UX que escapam.
