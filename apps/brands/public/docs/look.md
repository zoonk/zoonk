# Your colors and typeface

Your page can wear your own colors, corners and typefaces, so it looks like the rest of your website. Its lessons wear them too.

## What we read by ourselves

When we make your page, we open your website's home page once and take its colors, the shape of its buttons and its typefaces. They show once you've proved the website is yours.

Some websites can't be read. Your page then starts with our own look, and you can change it.

We never look again by ourselves. After you redesign your website, open **Settings**, then **Your page**, and press **Read your-website.com again**. It fills in the form, and nothing changes until you publish.

## Change it by hand

In your dashboard, open **Settings**, then **Your page**, and turn on **Your colors and typeface**. An admin or an owner can:

- Pick the color of the page, of its text and of its buttons.
- Pick a typeface for titles and another for the rest, or add your own files: WOFF2, WOFF, TTF or OTF, up to six of one typeface, 400 KB each. Only add one you may use on a website.
- Pick how round the corners are.

You see it all on your page before you publish, and you can undo it.

We keep your colors as you gave them. When words would be too faint to read, we draw them a little darker or lighter. The colors for a right and a wrong answer stay ours.

## Let your AI do it

Your AI already knows your design system if it works in your code. [Connect it](/docs), open it in your website's project, and say:

> Make our Zoonk page look like our website. Read our design tokens in this project: the page, text and button colors, the dark ones too if we have them, the corner of our main button, and the typefaces of our titles and our text. If we host the typefaces' files, attach them. Then suggest the change and give me the link.

It suggests the look, and [a person approves it](/docs/approving) from a sample of your page, the new one above the one you have.

## What your tokens become

| On your page    | What design systems call it                                                           |
| --------------- | ------------------------------------------------------------------------------------- |
| `colors.page`   | background, canvas, surface                                                           |
| `colors.text`   | foreground, ink, text primary                                                         |
| `colors.button` | primary, brand, accent, action. Not the color of the words on it, which we pick       |
| `dark`          | The same three from your dark theme. Without one, everyone sees the light colors      |
| `corner`        | radius, the one your main button has, in pixels up to 16. Rounder than that is `pill` |
| `title`         | font heading, font display, with its weight and its letter spacing                    |
| `text`          | font body, font sans                                                                  |
