---
name: zoonk-post-on-behalf
description: Use before anything an agent writes goes out under the user's account (issues, comments, review replies, discussions, pull requests in other repositories).
---

# Posting on behalf of the user

A post from the user's account is read as the user's own words, and they answer for it. Write it the way they would, with nothing that says an agent wrote it: no note, no model name, no "on behalf of" and no "Generated with" line.

## Before posting

- Get the user's go-ahead for this post. A public post can be cached or indexed even after it's deleted, and a go-ahead for one post doesn't cover the next. A standing approval in the user's own instructions, such as one for upstream bug reports through [zoonk-upstream-issue](../zoonk-upstream-issue/SKILL.md), counts, and the task's own PR here and its replies are [already approved](../zoonk-pull-request/SKILL.md#1-open-it).
- Check that the active account (`gh auth status`) is the one the user wants to post from.
- Keep private things out: product, company and customer names unless the user wants them, internal links and paths, private repositories, secrets, and logs with user data.
- Claim only what you verified. Say "once in about 200 builds", not "often".
- When a project's form asks whether AI wrote or helped with the post, answer truthfully.

## How it reads

The reader is busy, often reads it in a notification, and saw none of your work. Write what the user would type to a colleague, in first person:

- **The point comes first:** the answer, the find, the decision or the question, in the first sentence. No greeting, no recap of the thread and no account of how you got there.
- **Only what the reader doesn't have and will use.** Leave out what the thread already says, what you checked that turned out fine, the steps you took and status nobody asked about ("leaving this open"). Keep what the next person needs to act: where it shows and on which platforms, how to see it, and the one place in the code when you found the cause. A claim they may doubt gets the one fact, command or link that proves it. When nothing changed, one line says so.
- **As short as what it says:** a reply is a sentence or two and a find a few lines. Cut a draft that fills a screen, and fold what few readers need (a long log, full steps) into `<details>`.
- **Plain text.** A list only for steps or separate finds, a line or two each. A code block only for a command to run or exact output. Backticks only for a name the reader will search for or type. No headings, bold labels ("**Cause:**"), tables or emoji in a comment.
- **Short sentences in everyday words, one fact each,** without asides in parentheses. Drop what marks text as generated: em dashes, "it's not X, it's Y", lists of three, hedges ("it's worth noting", "it looks like"), a closing summary and an offer to help.

```markdown
Too much: Rechecked today (Dec 10). The fix isn't in a stable release yet: `latest` is 4.2.1, the version main pins, and the fix is only in `4.3.0-beta.2`. Nothing to change until then, so this stays open. Once `latest` is 4.3.0 or later, the next dependency update can remove the workaround.

Enough: Not released yet. The fix is in `4.3.0-beta.2` and `latest` is still 4.2.1.
```

An issue or a discussion keeps the headings its form gives it, and the text under each reads the same way.

## After posting

- Open the post to check it rendered (`gh issue view`).
- Give the user the link. Don't answer follow-ups without asking; drafting a reply for the user is fine.
