# Connect ChatGPT

Ask ChatGPT for a course, and approve what it writes before your team gets it. You connect it once, on the web.

1. Open [Plugins in ChatGPT](https://chatgpt.com/plugins), choose **+**, then **Add custom MCP server**.
2. Name it Zoonk, paste this address and choose **OAuth**.
3. Choose **Create as a plugin**, then **I understand and want to continue**, and install it.
4. Log in to Zoonk and pick your company.
5. Start a new chat, type `@` and pick Zoonk.

```text
https://api.zoonk.com/mcp
```

On ChatGPT Business, an owner or an admin adds it first.

If your company also has a public page on Zoonk, it's listed too. Pick the one that says your team.

## Codex

```sh
codex mcp add zoonk --url https://api.zoonk.com/mcp
```

Then log in:

```sh
codex mcp login zoonk
```

## Try it

These are examples of what you can say to ChatGPT:

> - How is each team doing with the courses they have?
> - Turn this policy into a short course for Support.

Next: [what you can ask](/docs/asking).
