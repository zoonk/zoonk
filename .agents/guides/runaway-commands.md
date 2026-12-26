# Runaway commands

One command that never ends can fill the disk or the memory for everyone on the machine. `cat a?.log > all.log` is harmless; `cat a?.log > ab.log` reads the file it writes and never stops. On macOS, `pnpm dev:guard install` stops such a command early. It sets up two things, and `pnpm dev:guard uninstall` removes both:

- **A limit macOS holds:** a program started from zsh can't write a single file over 200 GB. It ends with exit code 153 or "File too large". A job that needs more starts with `ulimit -S -f unlimited`.
- **A watcher that starts with the Mac:** once a second it looks at every command an agent started, with everything that came out of it, background jobs included (in a terminal where an agent runs, a person's background jobs count too). It stops one when:
  - one of its programs takes over 48 GB of memory (two thirds of the memory on a bigger Mac), or all of them together twice that. Main's development server takes 20 GB once every page has been opened;
  - it runs over 1,000 programs at once;
  - it fills the disk with 100 GB within ten minutes, or with more than what's left.

When a command ends by itself, the reason is at the end of its error output, where a hook puts it for Codex when that's a pipe, and in `~/.cache/zoonk/machine-guard.log`. Fix the command instead of running it again, and delete what it wrote.

The watcher leaves alone what no agent's command started: apps a person opened, simulators and PostgreSQL. After changing `scripts/dev/machine-guard.swift`, install again, and never try a runaway on the real disk: run the watcher on a small disk image with `--volume`, and with `--test-parent <pid>`, which limits it to the commands that process starts.
