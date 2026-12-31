# What to share from a day's work

How to go through a day of work and find every [engineering post](engineering-posts.md) in it for the owner's personal accounts.

## Read the day

- **Every pull request merged that day:** its description, then the diff and the discussion of the ones that look promising. A dull title can hide the best story: a `chore` that made builds twice as fast, a `test` that found a strange bug.
- **The conversations behind them,** when the harness lets you read them: the prompt that worked after others failed, the wrong turn, how an agent tested its own work, what a log or an agent's notes say word for word. A description leaves these out, and [the point is usually in them](engineering-posts.md#find-the-point-first): why the work was needed, and what it changed.
- **Changes to instructions, skills, hooks and scripts:** how we work with agents is one of the things people most want to see.

## What's worth a post

Ask of each one: would a founder or a CTO who has never heard of us stop scrolling, and leave with something to try or a reason to remember who built it? Write that reason down in one sentence before anything else: it becomes [the post's first line](engineering-posts.md#find-the-point-first).

- something we made faster, smaller or cheaper, with its measurement
- an unusual solution, or a cause nobody would guess
- a way agents test, review or correct their own work
- a prompt or an instruction that changed the result, quoted, with what happened before and after
- a feature that's a pleasure to watch
- a decision with a real trade-off, such as something we deleted or refused to build

Take all that pass and none that don't: a quiet day has no post, and padding one costs more attention than it earns. Several small finds with one lesson make one stronger post. Skip what we've already told, unless there's something new to say.

## Leave out

[What can't go public](../../../guides/public-github.md), a security problem someone could still use, and how our limits and defenses can be passed. The technique behind one of those can often be told without it. A product we haven't announced can be shown.
