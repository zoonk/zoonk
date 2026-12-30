# Update the plugin for AI tools

Claude Code, Codex, Grok and Antigravity install Zoonk for Brands from the public repository `zoonk/plugin`. Its files are [written from this one](../../../../apps/brands/AGENTS.md), and nothing else copies them there, so a release that changed them leaves the tools on the old copy until this runs.

From a checkout of the new tag, once production runs it:

```sh
gh repo clone zoonk/plugin <new folder outside the repository>
pnpm --filter brands plugin <that folder>
```

- **`git status` in that folder shows nothing:** the plugin didn't change.
- **It shows changes:** commit those files as `Zoonk <version in plugin.json>` and push to `main`. The request for the release covers it.
- **The command asks for a higher `VERSION`:** raise it in a pull request. The plugin waits for the release that has it.

## Directories

The directories where people find the plugin keep their own copy or watch the repository:

- **Our server's address, `https://api.zoonk.com/mcp`, stays the same:** with another one, everyone who connected has to connect again.
- **ChatGPT and Codex** take a file. From the same checkout, `pnpm --filter brands plugin:openai <file>.zip <the video's address>` writes it, with the reviewers' tests. It says so when a text is too long or a test names a tool that's gone. Upload it as a new version at platform.openai.com/plugins.
- **Grok's terminal** installs the commit its catalog names, so a new version needs a pull request to `xai-org/plugin-marketplace` with the new `sha`.
- **Claude** follows the repository by itself.
- **What people read about us there** is `apps/brands/src/plugin/listing.ts`. After changing it, change the forms that have no file: Claude's connector, Grok, Muse and Antigravity.
- **Reviewers sign in to Zoonk Demo,** a private company only the app stores' review account belongs to. `pnpm zoonk staff write-demo-company --apply` writes it or starts it over: run it before each submission, so what the last reviewer changed is gone and its customers' questions are recent. Their login never goes in these files or in the repository, only in a directory's private field.
