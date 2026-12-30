---
name: zoonk-social-post
description: Use when asked for a Zoonk social media post (X, LinkedIn, Instagram), a launch post, a thread, a carousel, post copy or post images, a profile's cover or bio, or to review or update one.
---

# Social posts

A Zoonk post sounds like a person showing a friend something cool: what it is, what problem it solves, one concrete example. It's short, it's positive, and its picture or clip is the real app. Each account has its own language ([step 3](#workflow)).

Read [voice](references/voice.md) before drafting and [platforms](references/platforms.md) before choosing lengths, sizes and link placement. Follow [copywriting](../copywriting/SKILL.md) for copy craft and run its [AI tells](../copywriting/references/ai-tells.md) self-check on every draft; this skill only adds what is Zoonk's own.

A post about something we found, fixed or made faster in our own code speaks to other developers, not learners. It has its own story, proof, accounts and pictures: write it as [engineering posts](references/engineering-posts.md) says, and use the workflow below from step 7. To find them in a day of work, start from [what to share](references/daily-finds.md).

A post or video about how Zoonk differs from other ways of studying, made only when the owner asks, follows [comparisons](references/comparisons.md) too.

A profile's cover, bio and other fields follow [profiles](references/profiles.md) instead of the workflow below.

## Workflow

1. **Find the one thing.** Read what changed: the GitHub release notes, the pull requests behind a feature, and the code and catalogs they touch. Pick the one thing a post shows, from the learner's side: what they can now do, and the problem it solves. A release gets one lead post and a few follow-ups, one feature each; it never gets a changelog.
2. **Check every claim against the code.** Labels exactly as the app shows them (the `.po` catalogs), numbers from `packages/core`, what needs Plus said plainly. When the code and a draft disagree, the code wins. Never write a feature, label or number the app doesn't have.
3. **Pick the accounts.** Zoonk's accounts get every post in both languages: English for the world, Portuguese for Brazil. The owner's personal accounts get one each: English on X, Portuguese on Threads. A personal post is first person and built only from things the owner has really said or done; when a draft needs a fact you don't have, ask the owner rather than invent one.
4. **Draft each account's post in its language,** with the [voice](references/voice.md). Write the Portuguese as Portuguese, not a translation, with the terms the [Portuguese style guide](../../../packages/i18n/.eloqnt/styleguide.pt.md) uses. Take the example goal from what the app itself suggests in that language (the goal box's example in `packages/learn/messages/<language>.po`): Spanish or the SAT in English, the ENEM in Portuguese. It carries no date, since [no plan has one](../zoonk-design/references/marketing-pages.md).
5. **Choose the media.** The clip when the point is a change (a goal becoming a lesson and a plan); a picture when it's one idea or one answer. A launch's lead post gets a clip. Instagram gets the carousel, its second slide standing alone.
6. **Make the media** as [pictures](references/pictures.md) says: post images, the carousel and the silent clip from the studio that draws the store screenshots, in one style. A video with narration or music is a [film](../zoonk-video/SKILL.md).
7. **Check.** Every claim against the code again; each post's first line said out loud on its own; lengths and link placement against [platforms](references/platforms.md); every image at full size and at 400 px wide, in each language; alt text that says what the picture shows, including the words in it.
8. **Store the posts** in the private marketing repository (below), each in the file of the account it goes out from, with one line on why it's built that way. Those files are what the owner reviews, edits and copies from, on any device. Hand the owner their links. The owner posts; nothing goes out from an agent.
9. **After posting,** record under the post what went out (link, date) and how it did (views, likes, reposts, saves, clicks) a few days later, so the next campaign starts from evidence.

## The marketing repository

Finished assets live in the private `zoonk/marketing` repository, never in this one. The owner posts everything for one account, then the next, so posts are filed by network and account, not by campaign:

```text
<network>/<account>/         such as instagram/zoonkbr, x/zoonkcom, linkedin/ceolinwill
  README.md                  its posts, then its profile's fields, with a link to its cover
  <campaign>.md              that account's posts, ready to copy, and what happened to each
media/<yyyy-mm>-<campaign>/  the pictures, stored once, and a README: what it announces, what to check before posting, the Zoonk commit they were rendered from
```

Its `AGENTS.md` has the rules for a posts file; read it before writing one. The two that shape every post: each text goes in its own `text` code block, so it copies in one click, and pictures are links with their alt text beside them, never embedded, since embedded ones push the texts apart.

The media is drawn again from the Zoonk commit its README names, so a product picture the studio can't draw yet is added there first. An engineering post's cards keep their data files beside them, with the script that proves the post.

## Never

- Engagement bait: "comment X and I'll send you", polls asking for a reaction, "you won't believe", countdowns, giveaways.
- Criticism of other tools or apps, by name or by hint. When the owner asks for a comparison, follow [comparisons](references/comparisons.md).
- A personal fact, quote or feeling the owner hasn't said, or a number neither the app nor a measurement shows.
- An example goal most people won't recognize, such as a niche exam.
- A whole phone screen, small text carried over from one, or a second idea in the same picture.
- A real learner's data, name or goal; sample learners only.
- A block of hashtags; a link that isn't zoonk.com or the repository.
