# Performance posts

A performance post tells other developers about a gain we measured in our own code: something got faster, smaller or lighter to run. The owner wants it to sound "like someone telling about a performance gain they made in their codebase".

These rules win over the [voice](voice.md), the [platforms](platforms.md) and the AI tells where they differ: technical words instead of everyday ones, no learner example, no link, and arrows between measured values.

## The tone

Posts by other developers that the owner picked as the target:

> We reduced thread start latency in Codex by ~75% (3.34s to 0.87s on macOS) via more intelligent prewarming.
>
> This is the time between hitting Enter in a new thread and kicking off the first model request.

> Made Static Generation in Next.js up to 28% faster
>
> It uses concepts from Vercel Fluid Compute to schedule work based on event-loop load and memory pressure.

> I switched from Shiki to Twinkleplop in Animotion
>
> • Bundle: 143 KB → 44 KB
> • Package size: 11 MB → 180 KB
> • Highlight speed: 11x faster (3.66 ms → 0.33 ms)
> • Deleted ~100 lines of async loading code

> Bun Compile reduced p90 latency on our api while cutting memory use by a third. We can serve 50% more requests in the same hardware at lower latency.

## Writing one

- **Open with the change and its number** in one plain sentence: what improved, by how much, and how when it fits. The change alone is enough when a list of results follows. Plain verbs do it: "we reduced", "made", "switched from X to Y".
- **Say what got better because of it,** in a sentence: the feature this code runs in and what the person using it no longer waits for ("It runs when you ask a question about your notes"). A reader doesn't know what "splitting texts into sections" is for. Follow the code to its callers to find it, and when the number covers one inner step, measure the whole action the feature waits on and use that. When nobody using Zoonk would notice, say what it saves us: a cheaper bill (never its amount), a shorter build.
- **Then a detail another developer would ask about:** what caused it or how it was fixed. State it flatly, and leave the rest out: within 280 characters on X and Threads, a little more only for a list. The device, the runs and the method are in the [card](../../zoonk-video/references/numbers-cards.md)'s footer, not the post.
- **Stop at the last fact.** It isn't a story building up to something: a short "Now it takes 5 ms." saved for the end is a punchline; that number belongs in the first line. A lesson, a tip or a line about how it felt is one too.
- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90, prewarming. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours, since readers don't know Zoonk's parts.
- **Several different results make a list,** `Metric: before → after`, in place of the details. One result at several sizes is the card's chart.
- **Keep the number honest where it's said:** "up to" and the input size do it. A line about the cases that didn't change ("Ordinary documents were already fast") adds nothing.
- **No link,** to the repository, the pull request or zoonk.com, on any platform.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.

## One of ours

> We made searching long documents up to 900x faster (7.8 s to 8 ms for 40,000 paragraphs).
>
> It runs when you ask Zoonk about your notes, so long ones no longer delay the answer.
>
> We joined all previous paragraphs just to get their length: O(n²). Now we keep a running total.

> A busca em documentos longos ficou até 900x mais rápida (7,8 s para 8 ms com 40 mil parágrafos).
>
> Ela roda quando você pergunta ao Zoonk sobre suas anotações e não atrasa mais a resposta.
>
> A gente fazia join dos parágrafos anteriores só para saber o tamanho: O(n²). Agora só soma.
