---
name: zoonk-capability-research
description: Use before choosing a substantial implementation, adding infrastructure or declaring a feature unavailable, to check what current libraries, platforms, AI models and products already do.
---

# Capability research

Find the simplest supported way to the user's outcome before building a subsystem a dependency may already own. Routine edits need none of this.

- **Start from the outcome, not the mechanism:** "resume work when an event arrives" leaves more options open than "build a polling service."
- **Read the installed version, not your memory.** Resolve the version from the owning workspace and read what ships with it: Next.js's bundled docs (`node_modules/next/dist/docs/`, from the app's folder), a library's types and source, and its skill when one is installed. Separate what the installed version does from what needs an upgrade, a setting or another service.
- **Check who already owns the behavior** before writing retries, scheduling, rate limits, validation or coordination: Workflow's steps, retries, durable waits, hooks and webhooks; Better Auth's protections; the AI Gateway's current model catalog and each model's shutdown dates; the platform's own components on iOS and Android.
- **Probe the one uncertainty that matters** with the smallest integration or a few representative AI inputs, within the authorization you have for spend and dependency changes, instead of building the feature to test an assumption.
- **Report** the chosen capability, its version, the source links and any limit left. A blocked probe is reported as unknown: missing evidence doesn't make a feature impossible.
