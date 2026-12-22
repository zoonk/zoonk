# Connect Cursor

Ask Cursor about your company's Zoonk page, and approve what it suggests.

1. [Add Zoonk to Cursor](https://cursor.com/install-mcp?name=Zoonk&config=eyJhdXRoIjp7IkNMSUVOVF9JRCI6Inpvb25rLWN1cnNvciJ9LCJ1cmwiOiJodHRwczovL2FwaS56b29uay5jb20vbWNwIn0%3D), and choose **Install**.
2. Log in to Zoonk when Cursor asks, and pick your company.

## By hand

Add this to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "zoonk": { "url": "https://api.zoonk.com/mcp", "auth": { "CLIENT_ID": "zoonk-cursor" } }
  }
}
```

Next: [what you can ask](/docs/asking).
