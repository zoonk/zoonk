# Engineering posts

An engineering post tells other people who build software something we learned: a trap we fell into, the cause of a strange bug, something we made faster, a way we help agents check their own work, a prompt that fixed a problem. It goes out from the owner's personal accounts, where people come for the tip and don't care about Zoonk. It works when a developer who has never heard of Zoonk understands it on its own and can check their own code the same day.

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## What it tells

The whole story, in the order the reader needs it:

1. **What happens, and to whom.** Open with the trap or the gain as the reader would meet it in their own work, with the number that shows its size. "You can find a missing index with 50 rows in the table" is theirs; "we fixed our orders query" is ours.
2. **Why,** with the smallest code that shows it. When a popular tool causes it too, show it in that tool: more readers write Tailwind classes than the CSS they compile to.
3. **The fix,** as code they can copy.
4. **How to find it in their own code:** the panel to open, the query to run, the pattern to search for.
5. **How to keep it from coming back:** the check, the rule or the test, when there is one.

Leave out a part only when there's nothing true to put in it.

**It's a tip, not news about the app.** Say "our app" and leave out Zoonk's name, its features and what its learners gain. So nothing waits for a release: a merged fix can be posted today. A feature is the one case that shows the app: let people see it work, then tell what was hard about building it. Keep dollar amounts and billed counts out, as in [anything public](../../../guides/public-github.md).

## Where it goes

- **X in English and Threads in Portuguese,** never both languages on one. Not LinkedIn or Instagram.
- **On X, one post,** as long as the explanation needs, with every picture attached in the story's order. It takes up to 20 photos, or one video.
- **On Threads, a thread,** since the app stops a message at 500 characters: one step per message, each with its own media and each making sense alone, since people see one without the others.
- **Media that shows the point,** one for each step that has something to show. A picture is 8:7, a little wider than tall, screenshots included: X shows a post's pictures as a row and crops any wider than about 1.18:1, so a 16:9 one loses its sides. A video goes alone in its post and stays 16:9:
  - Something that moves, or that a person uses, such as a new feature: a silent clip of the real thing, 5 to 20 seconds, starting on the interesting moment ([capturing videos](../../zoonk-commit/references/capture.md)).
  - A small change on a screen: screenshots, before and after when there is a before, cropped to the part that matters.
  - A number: a chart from the [card tool](../../zoonk-video/references/numbers-cards.md).
  - A cause, a fix, a check or a prompt: a code card from the same tool.
- **Code goes in the text too,** with an empty line around a snippet. X shows no code formatting, so there it's set in Unicode's monospace letters (𝚕𝚒𝚔𝚎 𝚝𝚑𝚒𝚜): write the draft with Markdown backticks, inline code included, and `node .agents/skills/zoonk-social-post/x-code.mjs <draft>` prints the post. Those letters don't run when pasted and a screen reader may skip them, so every snippet is also in a picture, with the plain code in its alt text. On Threads code stays plain, to fit its limit.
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

A developer telling another what they found. One of ours, short because it has one step:

> Every time we uploaded our Android app, a robot asked our AI to write it a study plan.
>
> The robot is Google's. It opens new builds and taps through the screens, looking for crashes. We repeated its walk on an emulator: 142 AI calls, for a student who doesn't exist.
>
> Now the robot gets a copy of a plan we already have. In that same test, 4 calls.
>
> If a button in your app calls AI, check whether Google's robot is pressing it too.

> Toda vez que a gente subia uma versão nova do app Android, um robô pedia um plano de estudos para a nossa IA.
>
> O robô é do Google. Ele abre cada versão e sai tocando nas telas atrás de travamentos. Repetimos o passeio num emulador: 142 chamadas de IA para um aluno que não existe.
>
> Agora ele recebe a cópia de um plano pronto. No mesmo teste, foram 4.
>
> Se algum botão do seu app chama IA, veja se o robô do Google também não está apertando.

- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours or what few developers know.
- **Plain verbs, stated flatly:** "we reduced", "made", "switched from X to Y". No number saved for a punchline, no line about how it felt.
- **Say "we" for what the team did.** "I" is for what the owner did.
- **Keep a number honest where it's said:** "up to", the input size, "stretched for the test". The device, the runs and the method go in the card's footer.
- **Several results of the same kind make a list,** `Metric: before → after`.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.
