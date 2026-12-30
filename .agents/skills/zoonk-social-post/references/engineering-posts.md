# Engineering posts

An engineering post tells other people who build software something we learned: a trap we fell into, the cause of a strange bug, something we made faster, a way we help agents check their own work, a prompt that fixed a problem. It goes out from the owner's personal accounts, where people come for the tip and don't care about Zoonk. It works when a developer who has never heard of Zoonk understands it on its own and can check their own code the same day.

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## What it tells

**One find, in at most 400 characters, code included,** in either language. People read it between two other posts, so each line has to earn its place:

1. **What we made better, and by how much.** The first words say what we did and what someone does or waits for when they feel it, then the before and after, then the size it was measured at: "We made searching long documents up to 900x faster (7.8 s → 8 ms for 40,000 paragraphs)". Use time when there is one, not a count of what the computer did. When it only shows at a large size, that size's numbers are the ones to give, with "up to". A find with no gain opens with the trap as the reader would meet it: "You can find a missing index with 50 rows in the table".
2. **The cause,** in a sentence, with the code that shows it.
3. **The fix,** as code or a step they can copy.

A number from a demo page built for the post never stands in for the gain in our app: it goes on a card.

**The pictures hold the rest:** how it works, the other results, the same thing in a popular tool such as Tailwind, how to look for it, how to keep it from coming back. Someone curious swipes; everyone else already has the tip. The text never describes them; only its code and its number appear in both.

**To shorten a draft, take things out;** don't squeeze the same facts into denser sentences. The gain, the cause and the fix stay. Out go the other results, the special cases, how we found it, the test's setup and any sentence that explains the one before it. When two finds are left, they're two posts.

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

A developer telling another what they found. Something we made faster:

> We made searching long documents up to 900x faster (7.8 s → 8 ms for 40,000 paragraphs).
>
> We joined all the previous paragraphs just to get their length: O(n²). Now we keep a running total.

A strange thing we ran into, in each language:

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

- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours or what few developers know.
- **Plain verbs, stated flatly:** "we reduced", "made", "switched from X to Y". No number saved for a punchline, no line about how it felt.
- **Say "we" for what the team did.** "I" is for what the owner did.
- **Keep a number honest where it's said:** "up to", the input size, "stretched for the test". The device, the runs and the method go in the card's footer.
- **Several results of the same kind go on a card,** and the strongest one in the text.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.
