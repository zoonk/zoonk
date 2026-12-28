# Sharing one machine

Agents working in parallel share the machine's memory, disk and devices. Read this before a heavy command, before booting a device, and before you hand back.

## Heavy jobs take turns

- Builds, test suites and E2E runs go through `pnpm dev:queue`, so parallel agents don't push the machine into swap. The root scripts (`pnpm start`, `pnpm build`, `pnpm test`, the E2E and device commands) and the Apple and Android Makefiles already queue. Prefix other heavy commands, such as `pnpm dev:queue pnpm --filter @zoonk/core test` (from a subfolder, `pnpm -w dev:queue <command>` runs it in that folder), and run `pnpm dev:queue` alone before booting a simulator or emulator, so the boot waits while every slot is busy. A job started inside a queued job runs at once, and CI skips the queue.
- 3D renders have their own line: `pnpm dev:render blender --background …`, and a script that starts Blender starts each one the same way. Up to three of one task's renders run at once, never two tasks' together, which hangs the GPU. When the GPU drops a render's work, the command stops it and says what to make again. Outside a checkout, `ZOONK_RENDER_TASK` names the task. For many short Cycles pictures, set `CYCLES_METAL_SPECIALIZATION_LEVEL=0`, which saves CPU on each one.
- The [Apple](../../apps/apple/AGENTS.md#simulators) and [Android](../../apps/android/setup.md#emulators-and-builds) guidance caps how many simulators, emulators and native builds run at once. On macOS, a lead whose lanes use them runs `pnpm dev:close-device-crash-alerts` each time it checks on them, so crash alerts don't pile up on screen. Never turn off the Mac's crash alerts (such as `com.apple.CrashReporter DialogType`): fix what crashes and close the alerts your devices opened.
- Keep local builds, test runs and simulators to what the change needs, and stop a server when you're done with it: an idle one still holds gigabytes, a dev stack the most.
- `pnpm dev:load` shows where the machine's CPU and memory went over the last day (`--hours <n>` for another window): by kind of job, by checkout and hour by hour, with queue waits, swap and memory compression. Read it before deciding what to cut or blaming a slow run on the code. Processes that live less than a sample, mostly compilers, show only in the share it can't name.

## When the machine is busy, run on GitHub

Run locally by default. When every slot is taken, whole suites (`pnpm test`, `pnpm e2e:api`, `pnpm e2e:main`, `pnpm e2e:sites` and Android's `build`, `test`, `lint` and `check` without overrides) print their GitHub command instead of waiting. A focused run still queues. Reuse a passing PR check when it covers the same suite and revision.

A hosted Mac minute [costs many times a Linux one](https://docs.github.com/en/billing/reference/actions-runner-pricing). Apple PRs check Swift formatting and ZoonkCore purity and run Core tests when their inputs change. Iterate locally with the queued `make -C apps/apple` targets `test-core`, `test-mac`, `test` or `ui-test`, narrowing with `ONLY_TESTING`. Batch checks that need GitHub on the same revision and simulator, using separate capture paths. Cancel only runs a newer one replaces for the same purpose. Keep the [final Apple checks](../../apps/apple/AGENTS.md#verification).

`measure-pages.yml` times pages on a runner of its own (`gh workflow run measure-pages.yml -f paths="/today /plan" -f base=main`), `prove-pr.yml` runs `pnpm pr:prove` on a runner and uploads `tmp/pr-media` (`gh workflow run prove-pr.yml --ref <branch> -f paths="/today /plan"`), and `preview.yml` deploys a pull request's Vercel preview.

Measure a CI change on a throwaway `ci/<name>` branch whose workflow copy adds a `push` trigger for it, and run the variants side by side as replicas in one run: runner speed varies too much between runs to show a small difference. Only the measured change goes on the task's branch, and the lab branch is deleted after.

Worktrees share the primary checkout's Turbo cache, and Vercel Remote Cache adds what CI ran, so typecheck, lint and test runs replay unchanged packages. Link a machine once in the primary checkout with `pnpm exec turbo login` and `pnpm exec turbo link` (it needs access to Zoonk's Vercel team); `pnpm worktree:setup` copies the link into each worktree, and runs then print "Remote caching enabled". Only builds hash the database URL, which differs between CI, the primary checkout and each worktree, so `pnpm start` keeps its builds out of the Remote Cache.

## Worktrees, branches and handing back

Every worktree fills the disk with its own builds and database copies.

- `pnpm worktree:setup` triggers a background sweep (`pnpm worktree:sweep` runs one now, `--dry-run` only lists, `~/.cache/zoonk/sweep.log` records each run). It deletes build output nothing touched for two hours in other worktrees, `/tmp` and `~/zoonk-review`, unless a process runs in that app's folder: a server or a build there keeps it, an agent's session at the worktree's root doesn't, so start a build from its app's folder. It also shuts down idle simulators and emulators no session has claimed. Week-old pictures, recordings, app builds and test results in `~/zoonk-review` go too, unless their folder holds a `.keep` file or git checkout. Notes, data and source stay.
- `pnpm pr:prove` keeps each checkout's base side as a worktree in `~/.cache/zoonk/prove-base/`, reused by its next run. The sweep removes its idle builds, and the whole checkout once the checkout it served is gone; `pnpm pr:prove --clean` removes it at once.
- `/tmp` and the harness's scratchpad are emptied on reboot: keep briefs, reports and evidence a run depends on in `~/zoonk-review` or another folder outside the repository.

- Make a second checkout with `git worktree add` and `pnpm worktree:setup`, never by copying a folder: a copy's `node_modules` links into the checkout it came from, so installing there rewrites that checkout's dependencies.
- Commits or file changes you didn't make in your worktree mean another agent is working there, such as an earlier or resumed session. Stop editing, find it, and tell your lead or the user instead of racing it.
- Stop only processes you started, by the PID or background task you recorded: other agents run the same commands, so the command guard refuses a stop by name. Stop your checkout's dev servers with `pnpm dev:stop`: a `pnpm dev` or `pnpm start` stack and a service run on its own (`pnpm --filter <app> dev`), and it waits until they exit.
- Before an agent hands back, it commits its work (its branch keeps the commits), stops the servers it started and closes the device sessions it opened with its harness's device tool. A device session outlives its thread, and the simulator leases wait on it.
- The agent that owns the task's PR pushes and keeps its worktree, since review fixes and the user's follow-up changes happen there; the harness removes it once the PR merges.
- A subagent or lane removes the worktree made for its slice. It reports first, since a session running inside the worktree loses its turn when the worktree goes; then, as its last command, it runs `git worktree remove <path>` from outside it, which refuses while uncommitted work is left. The next `pnpm worktree:setup` drops a removed worktree's database copies.
- A lead lands a lane's commits from its branch and doesn't need the lane's checkout. It removes the worktree of a lane that failed, was cancelled or handed back uncommitted work, once its commits are landed or dropped. Reviews and other read-only tasks run in the lead's checkout, without a worktree.
- A remote branch is deleted the moment it's no longer used: a trial branch once it lands or is abandoned, a lane's branch once its last commit is on the task's branch, and a branch you replace when you replace it.
