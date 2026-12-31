# Engineering posts

An engineering post tells other people who build software a true story with something in it they can use: a trap we fell into, the cause of a strange bug, something we made faster, a way we help agents check their own work, a prompt that fixed a problem. It goes out from the owner's personal accounts, where people stop for a good story, stay for the tip and don't care about Zoonk. A developer who has never heard of Zoonk understands it on its own and can check their own code the same day.

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## What it tells

**One find, told as the small true story it was, in at most 400 characters,** code included, in either language. Each line has to make someone want the next one:

1. **Open on the strangest true moment,** as someone met it: what a person saw, waited for or couldn't explain. The reader is curious before knowing the cause. When the gain is the surprise, it opens instead: "We made searching long documents up to 900x faster (7.8 s → 8 ms for 40,000 paragraphs)".
2. **Then why, which is the turn of the story.** It's usually two things that were each fine alone, or a precaution that caused the accident.
3. **Then how it ended:** the fix, as code or a step they can copy, and what it's like now. When we made something better, the post always says by how much, in time when there is one. When it only shows at a large size, give that size's numbers, with "up to".

**Find the story in the raw log, not in the summary.** A pull request says "14.2 → 0.9 s"; the build log, the agent's notes and the conversation hold what someone would repeat: the silent wait, the database that swore the session had 29 days left. Read those before drafting, pick the two to four moments that surprise, and quote them exactly.

**Then say the post in one sentence to someone who builds software.** If it comes out as "they made X faster with a flag", the story isn't in it yet.

A number from a demo page built for the post never stands in for the gain in our app: it goes on a card.

**The pictures hold the rest:** how it works, the other results, the same thing in a popular tool such as Tailwind, how to look for it, how to keep it from coming back. Someone curious swipes. The text never describes them; only its code and its number appear in both.

**To shorten a draft, take things out;** don't squeeze the same facts into denser sentences. The strange moment, the cause, the fix and the gain stay. Out go the other results, the special cases and any sentence that explains the one before it. When two finds are left, they're two posts.

**It's a tip, not news about the app.** Say "our app" and leave out Zoonk's name, its features and what its learners gain. So nothing waits for a release: a merged fix can be posted today. A feature is the one case that shows the app: let people see it work, then tell what was hard about building it. Keep dollar amounts and billed counts out, as in [anything public](../../../guides/public-github.md).

## Where it goes

- **X in English and Threads in Portuguese,** never both languages on one. Not LinkedIn or Instagram.
- **One post on each, never a thread,** with every picture attached in the order the reader needs them. Both take up to 20.
- **Media that shows the point,** one for each step that has something to show: what happens, why, the fix, how to check. A picture is 8:7, a little wider than tall, screenshots included: X shows a post's pictures as a row and crops any wider than about 1.18:1, so a 16:9 one loses its sides. A video goes alone in its post and stays 16:9:
  - Something that moves, or that a person uses, such as a new feature: a silent clip of the real thing, 5 to 20 seconds, starting on the interesting moment ([capturing videos](../../zoonk-commit/references/capture.md)).
  - A small change on a screen: screenshots, before and after when there is a before, cropped to the part that matters.
  - A number: a chart from the [card tool](../../zoonk-video/references/numbers-cards.md).
  - A cause, a fix, a check or a prompt: a code card from the same tool.
- **Code goes in the text too,** with an empty line around a snippet. X shows no code formatting, so there it's set in Unicode's monospace letters (𝚕𝚒𝚔𝚎 𝚝𝚑𝚒𝚜): write the draft with Markdown backticks, inline code included, and `node .agents/skills/zoonk-social-post/x-code.mjs <draft>` prints the post, or says how far over the limit it is. Those letters don't run when pasted and a screen reader may skip them, so every snippet is also in a picture, with the plain code in its alt text. On Threads code stays plain: `--plain` checks the length and prints the draft without its backticks.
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

A developer telling a friend about the odd thing that happened at work. "We made our deploys on Vercel 13 seconds faster with one flag" is a changelog entry. The same find, told:

> After every release build, our Next.js deploy on Vercel sat there for 14 seconds. The log said nothing.
>
> Turborepo was packing 396 MB into a cache no build could ever use. With Skew Protection on, the deployment's ID goes into the hash, and it's always a new one. 314 builds, 0 hits.
>
> If you use both, your deploy does this too. One flag took us to 0.9 s:
>
> turbo run build --cache=local:,remote:

A mystery, a culprit, an ending, and the reader may have the same problem. In each language:

> Every time we uploaded our Android app, a robot asked our AI to write it a study plan.
>
> It's Google's, looking for crashes in new builds. One visit made 142 AI calls in our test.
>
> Now it gets a copy of a plan we already have: 4 calls.
>
> If a button in your app calls AI, check whether Google's robot is pressing it too.

> Toda vez que a gente subia uma versão nova do app Android, um robô pedia um plano de estudos para a nossa IA.
>
> É do Google e procura travamentos em cada versão. No nosso teste, uma visita fez 142 chamadas de IA.
>
> Agora ele recebe a cópia de um plano pronto: 4 chamadas.
>
> Se algum botão do seu app chama IA, veja se o robô do Google também não está apertando.

- **The facts are the funny part, so tell them straight.** Add no joke, wordplay, exclamation or drama, and none of the lines that announce a story ("plot twist", "turns out", "you won't believe"). Forced is worse.
- **Give each line one thing that happens,** with someone doing it: Turborepo packs, the database swears, the icons catch the taps. An odd detail beats an adjective.
- **Never improve the story.** The moments, their order, the quotes and the numbers are what the log says. Leave out feelings nobody stated.
- **End on the last thing that happened,** or on what the reader can check in their own code. No moral.
- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours or what few developers know.
- **Say "we" for what the team did.** "I" is for what the owner did.
- **Keep a number honest where it's said:** "up to", the input size, "stretched for the test". The device, the runs and the method go in the card's footer.
- **Several results of the same kind go on a card,** and the strongest one in the text.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.
