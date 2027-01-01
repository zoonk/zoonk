# Connect Muse

Ask Muse Code about your company's Zoonk page, and approve what it suggests.

Run this in your terminal. Your browser opens: log in to Zoonk and pick your company.

```sh
muse mcp add zoonk --url https://api.zoonk.com/mcp --user &&
muse mcp login zoonk --oauth-client-id zoonk-muse
```

Then start Muse Code again. `/mcp` shows zoonk as connected.

## In the Muse app

If your Muse can add connectors, ask it to:

> Add a custom connector called Zoonk for the MCP server at https://api.zoonk.com/mcp, with OAuth.

## Try it

These are examples of what you can say to Muse:

> - What did customers struggle with this week?
> - Make a lesson on sending an invoice. Use the demo account.

Next: [what you can ask](/docs/asking).
