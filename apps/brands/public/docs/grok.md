# Connect Grok

Ask Grok about your company's Zoonk page, and approve what it suggests.

1. Open [Connectors in Grok](https://grok.com/connectors), choose **New Connector**, then **Custom**.
2. Paste this address and sign in.
3. Pick your company.

```text
https://api.zoonk.com/mcp
```

On Grok Business, an admin adds it in the console first, as **Other**.

## Grok Build, the desktop app

1. [Add Zoonk to Grok Build](https://cursor.com/install-mcp?name=Zoonk&config=eyJhdXRoIjp7IkNMSUVOVF9JRCI6Inpvb25rLWN1cnNvciJ9LCJ1cmwiOiJodHRwczovL2FwaS56b29uay5jb20vbWNwIn0%3D), and choose **Install**.
2. Log in to Zoonk when it asks, and pick your company.

## Grok Build, in the terminal

```sh
grok plugin install zoonk/plugin --trust
```

Then open Grok, type `/mcps`, pick zoonk and press `i` to log in.

## Try it

These are examples of what you can say to Grok:

> - What did customers struggle with this week?
> - Make a lesson on sending an invoice. Use the demo account.

Next: [what you can ask](/docs/asking).
