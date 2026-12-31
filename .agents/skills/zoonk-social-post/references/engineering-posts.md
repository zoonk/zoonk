# Engineering posts

An engineering post tells other people who build software one thing we did or found, in a few plain lines: something we made faster, a trap and its fix, something an AI agent did, a prompt that worked, a feature or a game we're building. It goes out from the owner's personal accounts, where people don't care about Zoonk. A developer who has never heard of us understands it on its own, and when it holds something to use, can use it the same day.

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## What it says

**The first line is the whole story,** in one plain sentence. Someone who reads only that line knows what happened and why it's interesting, so it carries the context a stranger lacks, such as what kind of game it is and that it isn't out yet. A post about one part of something says it's one part: "a game where you prove the Earth is round" makes one mission sound like the whole game.

When we made something better, it says what, by how much, as one number, and how:

> We made our Next.js builds on Vercel 13 seconds faster with one flag:

Otherwise a person, an agent or the team does something, and it says what came of it:

> We asked an AI agent to play the space game we're building and write down every time it gets bored.

> We made our small icons easier to tap, and they started stealing taps from the link above them.

**Then two or three short lines, one fact each:** the code or the setting that did it, why it works, what happened next. Stop at the last fact, a number or a quote if there's one.

**The surprise is all the storytelling a post needs:** a cache no build could use, an AI bored after two minutes, a type Apple says to avoid that turned out to be the fix. Say it as a plain fact. A scene set first, a point held back, a teaser ("we lost something: …") or a closing line that sums it up ("our tests never told us any of that") reads as machine-written. When nothing in it surprises, there's no post.

**About 200 characters is right, code aside,** in either language. The [script](#where-it-goes) refuses more than 280, or 400 with the code. After writing it, take out each sentence in turn and leave out every one the post works without. These always go:

- what only we care about: the times in a log, the names of keys and screens, how long it took us to understand
- a value that isn't the point, the other results, the special cases
- a sentence that explains the one before it

**It's about what others can take from it.** Our own trouble isn't a story: "our build ran for an hour until CI gave up" interests nobody, and what fixed it does. A bug that's really a library's isn't ours to tell.

**The pictures hold the rest:** how it works, the other results, the same thing in a popular tool such as Tailwind, how to look for it, how to keep it from coming back. Someone curious swipes. The text never describes them; only its code and its number appear in both. A number from a demo page built for the post never stands in for the gain in our app: it goes on a card.

**Say "our app"** and leave out Zoonk's name and what its learners gain. So nothing waits for a release: a merged fix can be posted today. For a feature, let people see it work, then say what was hard about building it. Keep dollar amounts and billed counts out, as in [anything public](../../../guides/public-github.md).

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

The way you'd tell a colleague at the next desk, straight to the point:

> We asked an AI agent to play the space game we're building and write down every time it gets bored.
>
> It got bored after 2 minutes.
>
> Later it got wings and wrote: "Still fun. But nothing to fly TO."

- **Short sentences with someone doing something:** "we were packing 396 MB into a cache no build could ever use".
- **Facts as they are.** No joke, drama, adjective or moral of ours, and no question to get replies.
- **Quote the agent, the log or the prompt word for word.** They're often the best line, and a prompt people can copy goes in whole. Look for them in the raw log or the conversation, since a pull request leaves them out.
- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours or what few developers know.
- **Say "we" for what the team did.** "I" is for what the owner did.
- **Keep a number honest where it's said:** "up to", the input size, "stretched for the test". An estimate never reads as something that happened, and a warning in a README doesn't fix that, because the owner posts without opening it. The device, the runs and the method go in the card's footer.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.

> Pedimos para um agente de IA jogar o jogo espacial que estamos criando e anotar toda vez que ficasse entediado.
>
> Em 2 minutos, ele já estava entediado.
>
> Mais tarde, ganhou asas e escreveu: "Ainda é divertido. Mas não tem PARA ONDE voar."
