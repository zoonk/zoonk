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
- **Then a detail or two another developer would ask about:** what caused it, what the number measures, or where it doesn't apply. State each one flatly, and leave the rest out: within 280 characters on X and Threads, a little more only for a list. The device, the runs and the method are in the [card](../../zoonk-video/references/numbers-cards.md)'s footer, not the post.
- **Stop at the last fact.** It isn't a story building up to something: a short "Now it takes 5 ms." saved for the end is a punchline; that number belongs in the first line. A lesson, a tip or a line about how it felt is one too.
- **Use the technical name** when there is one: O(n²), ISR, `React.lazy`, p90, prewarming. Describing a known thing in everyday words ("measure them", "pages nobody came back to") sounds like an ad for it. Explain only what's ours, since readers don't know Zoonk's parts.
- **Several different results make a list,** `Metric: before → after`, in place of the details. One result at several sizes is the card's chart.
- **Keep the number honest where it's said:** "up to", the input size, or a last line such as "Ordinary documents were already fast."
- **No link,** to the repository, the pull request or zoonk.com, on any platform.

## In Portuguese

Write it again from the facts, the way a Brazilian developer posts. Terms they say in English stay in English (cache, build, deploy, bundle, crawler, join), the ones they say in Portuguese don't (escritas no cache, latência, sob demanda), and verbs like "cachear" and "renderizar" are normal. Numbers print as 7,7 s, 40 mil and 1.600x.

## One of ours

> We made splitting long texts into sections up to 1,600x faster (7.7 s to 5 ms for 40,000 paragraphs).
>
> To find a paragraph's section, we joined all the previous ones just to get their length, so it was O(n²). Now we keep a running total.
>
> Ordinary documents were already fast.

> Dividir textos longos em seções ficou até 1.600x mais rápido (de 7,7 s para 5 ms com 40 mil parágrafos).
>
> Para saber a seção de cada parágrafo, a gente fazia join dos anteriores só para calcular o tamanho: O(n²). Agora só vai somando.
>
> Com documentos comuns já era rápido.
