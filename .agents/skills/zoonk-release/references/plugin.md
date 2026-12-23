# Update the plugin for AI tools

Claude Code, Codex, Grok and Antigravity install Zoonk for Brands from the public repository `zoonk/plugin`. Its files are [written from this one](../../../../apps/brands/AGENTS.md), and nothing else copies them there, so a release that changed them leaves the tools on the old copy until this runs.

From a checkout of the new tag, once production runs it:

```sh
gh repo clone zoonk/plugin <new folder outside the repository>
pnpm --filter brands plugin <that folder>
```

- **`git status` in that folder shows nothing:** the plugin didn't change, as in most releases.
- **It shows changes:** commit those files as `Zoonk <version in plugin.json>` and push to `main`. The request for the release covers it.
- **The command asks for a higher `VERSION`:** raise it in a pull request. The plugin waits for the release that has it.
