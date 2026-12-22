# Connect Grok

Ask Grok about your company's Zoonk page, and approve what it suggests.

1. Open [Connectors in Grok](https://grok.com/connectors), choose **New Connector**, then **Custom**.
2. Paste this address and sign in.
3. Pick your company.

```text
https://api.zoonk.com/mcp
```

On Grok Business, an admin adds it in the console first.

## Grok in the terminal

```sh
grok mcp add --transport http zoonk https://api.zoonk.com/mcp
```

Next: [what you can ask](/docs/asking).
