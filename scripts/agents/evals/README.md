# Agent evals

Tasks our coding agents kept failing in real sessions, run again on the instructions, skills, hooks and commands in this checkout. Use them to see whether a change to any of those makes agents better, before it reaches every session.

```sh
pnpm agents:eval --list                      # the cases, and what each comes from
pnpm agents:eval --commands                  # the command guard alone: seconds, no model
pnpm agents:eval --ref origin/main --runs 4  # the baseline
pnpm agents:eval --runs 4                    # your working tree, uncommitted edits included
pnpm agents:eval read-database --runs 4      # one case
```

It needs macOS and a signed-in `claude`. Runs spend that account's usage: about 10 tool calls each. Name other accounts' config folders in `ZOONK_EVAL_ACCOUNTS`, separated by colons, to spread them; a run that meets a usage limit moves to the next one.

## What an agent gets

A clone of the checkout, in a folder that looks like any linked worktree, with everything a real session loads:

| What an agent sees                                   | Where to change it                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| `AGENTS.md`, guides, skills                          | the files themselves                                                 |
| Hooks and permissions                                | `.claude/settings.json`, `scripts/agents/`                           |
| Commands such as `pnpm db:query`                     | the scripts themselves, and the stub that answers for them in a case |
| T3 Code's part of the system prompt                  | `environment/system-prompt.md`                                       |
| T3 Code's tools, their descriptions and their errors | `environment/t3-tools.json`, `environment/t3-server.mts`             |
| What `gh`, `pnpm`, `psql` and the like answer        | `environment/shim.mts`, or a case's own `stubs`                      |

`git push` reaches a bare copy beside the checkout, and macOS refuses a session everything else: reading the home folder beyond its tools, writing outside its own folder, signals to other processes, local sockets and Postgres, and the real `gh`, `psql` and `vercel`. It can still read the Claude login it signs in with, and it has the network, so **run it only on code you trust**, never on a contributor's branch you haven't read.

## Adding a case

Copy a file in `cases/` and add it to `cases.mts`. A case is the message the agent gets, the state it finds, and checks in code on what it did:

- Take it from a failure that happened more than once, and say in `history` what it was. Write the state that led to it, not only the last command: the same request worded another way often passes.
- Run it on `origin/main` first. A case that passes there shows nothing about a fix.
- Read a failing and a passing transcript (`session.jsonl` in the results folder) before you trust a check: a wrong check looks just like a wrong agent.
- Names, data and paths are invented. This repository is public, so nothing comes from a real session as it was.

A mistake in how a command is judged goes in `commands.mts`, which needs no model and answers the same every time.

## Reading a score

Agents vary from run to run, so compare at least 4 runs a side and treat a difference of one run as none. "Not reached" means no run got to what the check is about. Failed tool calls and calls a run show a change's cost: a rule that adds calls without better checks is a loss ([testing a change](../../../.agents/guides/instruction-changes.md#testing-a-change)).
