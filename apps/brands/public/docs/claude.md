# Connect Claude

Ask Claude about your company's Zoonk page, and approve what it suggests.

1. [Add Zoonk to Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Zoonk&connectorUrl=https%3A%2F%2Fapi.zoonk.com%2Fmcp). The name and address are filled in.
2. Choose **Add**, then **Connect**.
3. Log in to Zoonk and pick your company.

On a Team or Enterprise plan, an owner of your Claude organization adds it first. Then each person connects.

## Claude Code

Run this, then type `/mcp` in Claude Code to log in:

```sh
claude plugin install zoonk --marketplace zoonk/plugin
```

Claude Code can also open your product, take the pictures and send them: it's the shortest way to a [lesson](/docs/writing-lessons).

## Try it

These are examples of what you can say to Claude:

> - What did customers struggle with this week?
> - Make a lesson on sending an invoice. Use the demo account.

Next: [what you can ask](/docs/asking).
