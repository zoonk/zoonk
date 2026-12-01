# Stored content outlives its prompt

Content Zoonk stored is reused whatever prompt, model or style version wrote it. That covers shared and private content alike (lessons, graphs, outlines, items, pictures, clips), plus anything saved so a model call isn't made twice (a saved draft, a skip, a cached answer). Rewriting on every prompt change runs up cost for content that may be fine, so a prompt change never makes anything run or rewrite again on its own.

- No reuse key, lookup or replay depends on the current version, staff tools included. A drafting tool that replays an old result after a prompt change is working as intended.
- A row may record the version that wrote it, as provenance does, and a person may browse or filter by it. No reuse or replay decision reads it; only a person's deliberate rewrite, such as Admin's regeneration filter or an ops script, picks rows by it.
- Content a later change can improve, or that turns out broken, is fixed on purpose. A staff person proposes a content fix (`pnpm zoonk staff fixes propose`, [fixing content](../skills/zoonk-staff-data/SKILL.md#fix-content)), written by hand when a drafting tool replays an old result, and a staff person approves it in Admin with a passkey. When a PR fixes a flaw existing content also has, plan fixing that content too, as approved fixes sized and costed first.
- The lint rule `zoonk/no-current-prompt-version` keeps core and the apps from computing a current version; only `packages/ai` does, to label what it writes. A line that disables it says what the version labels and that no lookup reads it.
