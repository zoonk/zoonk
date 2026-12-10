# Agent orchestration

When to hand work to another agent, and which small file covers each part of doing it. Approval and verification rules apply to every agent, at every level.

## When to delegate

- A subagent costs a fresh start: it knows only its brief, reads the repository's instructions again and returns only a summary. Delegate when that pays for itself: independent parts big enough to repay that start and run in parallel, a part another model should do ([models](models.md)), a large read (below), or a read that must come from eyes that didn't build the change. Split by what each part needs to know (a screen, a package, a platform), so two agents never read the same files to answer one question. Touching several areas or platforms isn't a reason on its own: a small change repeated on each platform (a label, a field, a rule) is one agent's work, since each lane would read the same instructions again to change a few lines. Do a handful of tool calls yourself.
- **Brief it like a peer:** the goal, what's done and what's ruled out, the branch and the files worth reading, what to hand back, and any rule it must hold that it couldn't find itself. A brief for a screen carries its [sketch](../skills/zoonk-design/references/show-first.md#the-sketch) and its picture, never a list of the screen's lines, since a lane builds what its brief describes. A brief that reaches more than one platform tells the agent to fix the [drift](../../AGENTS.md#architecture-shared-by-all-workspaces) it finds and never list it. A new agent or a new model gets a short written brief, never the whole history: a model can't reuse another's prompt cache, so its first turn on a long conversation pays to cache all of it.
- **Fresh agents for new work:** a lane hands back when its slice is done. The next slice or a review gets a new agent with a short brief (the goal, the branch, what's done), not another message to a lane that already carries its whole history. A fix round on a slice (review findings, a failing check, a leftover) goes back to the lane that built it if that lane handed back less than an hour ago: its history is still cached, so finishing there costs less than a new agent's start of about 40 calls spent reading. Write that message as you would the new agent's brief, minus what the lane already knows: the outcome each item asks for rather than only its suggested fix, and every platform and shared piece it touches. After an hour the cache has expired and a new agent is cheaper.
- **Hand large reads to a helper:** an agent's whole context is read again on every turn, but a helper starts by loading the repository's instructions again, so it pays only for a read that really is large: a long CI or build log, a sweep across the repository, or many files read to answer one question. Give it to a helper on Haiku or Luna ([models](models.md)) that returns only the lines and facts that matter. Read the files you're about to edit, and ordinary searches and lookups, yourself.
- A subagent that splits work follows these files the same way, and its brief says so.

## Pick the model

Which model and reasoning effort each kind of task gets, what to do when one isn't available, and how provider accounts are chosen: [models](models.md).

## Lanes

Splitting a large task among agents that land on one branch, who owns the shared pieces, and what runs once per PR: [lanes](lanes.md).

## Waiting

Every wait is one command that blocks until the thing is done, never a sleep and a check per turn: [waiting](waiting.md).

## Cross-model review

The one adversarial review a PR gets from the other model family before it's marked ready: [cross-model review](cross-model-review.md).

## Design debate

Two models from different families debate a big feature or a structural change before any code: [design debate](design-debate.md).

## Exceptions

What an agent does when a rule looks wrong for its case, and where a task with lanes records it: [when a rule looks wrong](exceptions.md).

## Sharing one machine

The queue for heavy jobs, device limits, worktrees, branches and what to do before handing back: [sharing one machine](shared-machine.md).

## Testing an instruction change

Running agents on the old and new text of a rule before keeping it: [testing an instruction change](instruction-changes.md).

## In T3 Code

What T3 Code's own instructions leave out about starting, messaging, waiting on and moving subagents: [T3 Code](t3-code.md).
