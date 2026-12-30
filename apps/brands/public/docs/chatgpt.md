# Connect ChatGPT

Ask ChatGPT about your company's Zoonk page, and approve what it suggests. You connect it once, on the web.

1. Open [Plugins in ChatGPT](https://chatgpt.com/plugins), choose **+**, then **Add custom MCP server**.
2. Name it Zoonk, paste this address and choose **OAuth**.
3. Choose **Create as a plugin**, then **I understand and want to continue**, and install it.
4. Log in to Zoonk and pick your company.
5. Start a new chat, type `@` and pick Zoonk.

```text
https://api.zoonk.com/mcp
```

On ChatGPT Business, an owner or an admin adds it first.

## Codex

```sh
codex plugin marketplace add zoonk/plugin &&
codex plugin add zoonk@zoonk
```

Then log in:

```sh
codex mcp login zoonk
```

Codex can also open your product, take the pictures and send them: it's the shortest way to a [lesson](/docs/writing-lessons).

## Try it

These are examples of what you can say to ChatGPT:

> - How many people learned on our page this week?
> - Make a lesson on sending an invoice. Use the demo account.

Next: [what you can ask](/docs/asking).
