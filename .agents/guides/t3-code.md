# T3 Code

What T3 Code's own instructions leave out about running subagents with its tools. [Orchestration](orchestration.md) says what to delegate.

## Starting one

- Give each `delegate_task` a `title` of a few words naming its area and outcome, so the sidebar shows who does what.
- Reasoning effort goes in `target.options` (`effort` for Claude, `reasoningEffort` for Codex); a bare `effort` key is ignored. `t3_thread_configure` without `modelSelection` shows what a thread got.
- A child gets its own worktree only from `isolation: "worktree"` at dispatch, cut from your thread's commit, so dispatch an investigation that may turn into a fix that way.
- Run read-only reviews with `runtimeMode: "auto"` and the limits in the brief: under `"approval-required"` a reviewer waits on its first command for an approval no tool can grant.

## Talking to one

- Make T3 calls one at a time and put everything for one thread in one message: the user declines bursts of parallel calls and wide `t3_thread_list` sweeps.
- Send to a running thread with `t3_thread_send` mode `auto` or `steer`; `queue` waits for its turn to end, which in one long turn is never. Pass thread ids exactly as given, prefix and `%3A` included.
- A child blocked on a question shows up as a pending request; answer it with `t3_pending_request`.

## Waiting on one

- A "completed" notice whose text says it's waiting on something is a pause, not an end: read the thread (`t3_thread_read`) and steer it at once if what it waits on isn't really running.
- A lane that ends its turn with work still pending looks done in the sidebar. A lane holds a wait with `t3_background_wait` on a command that ends when the work does, or with `watch_pull_request`, re-armed after every push.

## Moving or stopping one

- `task_cancel` also stops everything the task delegated. To move a coordinator, have it write its handoff and end its turn, then dispatch its successor.
- A turn stopped by a usage limit resumes at the reset, even after `task_cancel`. Read its thread before dispatching its work again, and tell the replaced thread to do nothing, so the resumed turn stands down.
- `t3_thread_configure` can't move a thread mid-turn or one holding background tasks; move it when idle. A scheduled task keeps the provider its thread had when the task was made, so make it again after the thread moves.
