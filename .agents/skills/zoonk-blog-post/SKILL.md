---
name: zoonk-blog-post
description: Use when asked to write, rewrite or review a post for the Zoonk blog (apps/blog), such as a release or launch post.
---

# Blog posts

A reader should finish a Zoonk post thinking "they solved a problem I actually have" and wanting to try it. Be straightforward: help the reader relate to the problem, show clearly how Zoonk solves it, and leave out everything else. No marketing fluff. A post is read by newcomers deciding whether to try Zoonk, so zoonk-design's [Marketing pages](../zoonk-design/references/marketing-pages.md) applies to it.

[Zoonk 2.6](<../../../apps/blog/src/app/(post)/2026/zoonk-2-6/page.mdx>) is the model for release posts, and [Zoonk 2.0](<../../../apps/blog/src/app/(post)/2026/zoonk-2/page.mdx>) is the model for launch posts. Read the matching one and look at its pictures before you write.

## 1. Pick what to show

- A release post covers everything shipped since the previous blog post, not only the newest release tag.
- **Find the main story first.** Commit titles and release-note bullets weigh every change the same, and one title can hide a redesign of the whole app. Rank the changes by how much of the product a learner sees change and how many learners meet it: the screens a PR's before-and-after pictures cover, what its description says changes for a learner, and how big its diff is. The top one leads: the title makes one clear promise about it, the intro and the post's first screen show it, and it gets the first section. When it reshapes most screens, such as a redesign or a new way to study, it is the post: most sections walk it screen by screen in the order a learner meets them, and the other changes follow.
- Then give two or three more of the changes that solve the biggest learner problems, from the release notes' Highlights and Features, a section each. Put the rest in a short list and link to the GitHub releases.
- Leave out fixes, polish and speed work unless a reader would notice them right away. A post isn't a changelog.
- A feature goes in only if a reader can use it on the web today. Leave the Apple and Android apps out until they're in their stores ([the store check](../zoonk-release/SKILL.md#2-read-what-changed)).

## 2. Write it

Write as the founder: "I" for his own view, "we" for Zoonk and "you" for the reader.

- **Skip warm-up openers:** never open with how long it's been since the last release, how many updates shipped, or announcement throat-clearing ("Five days after 2.4…", "Starting today…", "We're excited to…"). Lead straight with what you can do now or the problem it solves.
- **Start each section from a problem the reader recognizes:** the exam, the move abroad, the hour lost installing compilers, the moment a lesson stops making sense. Make the frustration concrete, then show clearly how Zoonk solves it with an example a reader can picture, such as "If you keep writing 'I live here since 2020,' it shows you the rule behind it."
- **Plain and direct, no marketing copy:** short paragraphs, everyday words and a picture every few paragraphs. Skip hype, slogans and filler wrap-up lines. A section takes a few short paragraphs, not a list of everything the feature does, and the whole post takes about five minutes to read.
- **Say only what's true today.** Check every claim, label and number against the code and the English catalogs, the way the release notes do. Quote each label exactly as the app shows it, and say plainly what needs Plus.
- **Opinions are fine when they're real**, such as "I don't like streaks."
- **Run the self-check** in [copywriting's AI tells](../copywriting/references/ai-tells.md) and rewrite whatever it flags.

Leave out how we built it:

- Models, prompts, evals, quality scores, internal names, PR numbers and the bugs we fixed along the way.
- Stories from PR descriptions, testers or previews, such as "a beginner told us…". The reader wants to know what the feature does for them, not where the idea came from.

## 3. Show it

Every feature section shows the real product. Pictures are what make a reader want it, so spend the effort here.

- **Screens:** one `Screens` row per section, with one to three phone screenshots. Each gets a short caption that says what the reader gets, such as "Help on any screen". Show the feature's best moment with realistic data, never an empty state, a loading screen or placeholder text.
- **Motion:** when a still can't show the point, such as a conversation that follows along, use a short muted clip that loops.
- **Poster:** the post's color, its title in two parts and two of its screens draw its poster on the blog's index and its first screen ([posts.json](#the-post-in-postsjson)). They come from the post's own screenshots, so there's no cover to make.
- **Social card:** an `opengraph-image.png` (1200×630) with an `opengraph-image.alt.txt` next to the page.
- **Light and dark:** every screenshot and clip comes in both versions (`<name>.webp` and `<name>-dark.webp`).
- **Alt text:** describe what each picture shows, including any text the reader would read on it.

Capture from the running app (`pnpm start`), using sample learners only (`pnpm dev:persona`, see the [development guide](../zoonk-persona-walkthrough/references/passes.md)), never a real learner's data. `pnpm pr:capture --steps <file> --schemes light,dark --viewports phone` shoots the 390×844 phone screen. Save each shot as a WebP at 780×1688 in `apps/blog/public/blog/<year>/<slug>/`. When a post needs many screens, delegate the capture.

## 4. Put it together

- The post goes in `apps/blog/src/app/(post)/<year>/<slug>/page.mdx`, with `metadata` (`title` and `description`) and the same title as its `# Title`, which draws the first screen from the post's entry in `posts.json`. The body starts right after it with the intro, which the page sets large.
- A release post's title is "Zoonk <version>: <what the reader gets>". The intro is one or two sentences stating straight what's new for the reader.
- The layout adds "Read next" and the goal box after every post, so end with your last line.
- The components are in `apps/blog/src/components`: `Screens` and `Screen`, `Picture` (one wide picture), `CardLinks` and `YouTube`.
- Open the PR with [zoonk-pull-request](../zoonk-pull-request/SKILL.md), run `pnpm preview` and link the post on it in the PR body ([preview](../zoonk-pull-request/references/preview.md)). A release post fails code quality, and won't deploy, until that version's Production Release succeeds; never work around a failed release: note it in the PR and handoff, and rerun the check once it deploys.

### The post in posts.json

Add the post to the top of `apps/blog/src/app/posts.json`; the build stops on a tone, a face or a title it doesn't know. Look at the index and the post afterwards, at a phone's and a laptop's width, in light and dark.

- `id` (`2026/zoonk-2-13`), `date` (`2026-11-12`), `title` (word for word the page's) and `authorId`.
- `tone`: `blue` for goals, plans and exams, `mint` for talking, `violet` for the Trickster and work, `peach` for exploring, `sky` for lessons. Pick another one that fits when the posters beside or under it would share it.
- `poster`: the title in two short halves, taken from its own words and without the release, which the note under it shows. The second half takes the accent color. A title with three claims keeps its one or two strongest; screen readers still get all of it.
- `screens`: two of the post's screenshots by `name`, the one that shows the title's promise first, since the index shows only that one. `from` and `to` cut each to its best part, in the phone screen's 844 pixels: start just above a heading, never through a line, and keep 300 to 500 of them.
- `buddy`, optional: Zu's face behind the screens (`cheer`, `happy`, `kind`, `proud`, `think` or `wow`). An essay with no screens has Zu alone, or its painted `cover.webp` with `coverAlt`.
