# Connect Claude

Ask Claude for a course, and approve what it writes before your team gets it.

1. [Add Zoonk to Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Zoonk&connectorUrl=https%3A%2F%2Fapi.zoonk.com%2Fmcp). The name and address are filled in.
2. Choose **Add**, then **Connect**.
3. Log in to Zoonk and pick your company.

On a Team or Enterprise plan, an owner of your Claude organization adds it first. Then each person connects.

If your company also has a public page on Zoonk, it's listed too. Pick the one that says your team.

## Claude Code

Run this, then type `/mcp` in Claude Code to log in:

```sh
claude mcp add --transport http zoonk https://api.zoonk.com/mcp
```

## Try it

These are examples of what you can say to Claude:

> - Which courses can our team take on Zoonk?
> - Turn this policy into a short course for Support.

Next: [what you can ask](/docs/asking).
