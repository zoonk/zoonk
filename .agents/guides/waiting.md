# Waiting

A turn spent checking whether something is done costs as much as a turn of real work, since it reads the agent's whole context again. So every wait is one command that blocks until the thing is done, never a sleep and a check per turn.

- **A build, a test run or a review** runs as a background command the harness waits on.
- **CI on a draft PR** is one background command that ends when no check on the head commit is still running, such as `gh pr checks <pr> --watch` once the runs have appeared, held with the harness's background wait (T3 Code: `t3_background_wait`). T3 Code's PR watch is unreliable on a draft (it missed some drafts' passing checks and woke early on another while a required check still ran), so this wait is the exception to its rule to use only the watch for PR waits.
- **CI on a ready PR** uses the harness's own CI or PR watch when the agent has one. Otherwise run one background `gh run watch <run id> --exit-status` (or `gh pr checks <pr> --watch`), never repeated `gh run view` or `gh run list`.
- **A server, a process or free memory** gets one shell loop that returns when it's ready (`until curl -sf <url>; do sleep 5; done`), never turns of `sleep 2` and `pgrep`.

Nothing wakes a lane whose turn has ended, so it waits inside its turn; otherwise it stops until its lead notices.
