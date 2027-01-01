# Put a lesson on your website

Paste a little code, and a lesson plays inside your own page, such as a help article. It lines up with your text and wears your page's look. The button at its end opens your product in a new tab, so nobody loses the article.

## Copy the code

In your dashboard, open the lesson, press ••• and then **Link and QR code**. **Copy code for your website** copies this, for your lesson:

```html
<iframe
  src="https://marlowick.zoonk.app/en/embed/3cef48bb-3e4a-8869-8281-bd923ba2aa52"
  title="Send an invoice from your phone"
  loading="lazy"
  width="100%"
  height="480"
  style="display:block;width:100%;height:clamp(400px,65svh,500px);border:0"
></iframe>
```

Paste it where the lesson should play. Change the lesson later and your website shows the new one, with nothing to paste again.

## Or ask your AI

If your AI edits your website and [works with your page](/docs) too, tell it:

> Put our lesson on sending an invoice in the help article about invoices, right after the second step. Use the code get_lesson gives you, as it is.

## In a site builder

Look for a block called **Embed**, **HTML** or **Custom code**, and paste the code into it. Some take only an address: give them what's between the quotes after `src=`.

We've tried it in plain HTML pages only, not yet in WordPress, Webflow, Squarespace, Wix, Shopify, Framer or Notion. Some builders allow code only on a paid plan.

## If it doesn't show

Your website may have a rule about what it can hold, called a content security policy. Whoever runs it adds your page's address to `frame-src`:

```text
frame-src https://marlowick.zoonk.app
```

## Light and dark

Where your page has colors for dark too, the lesson follows each person's device. If your website has its own dark switch, have it tell the lesson, where `frame` is the iframe:

```js
frame.style.colorScheme = "dark"; // or "light"
```

## Its height

Change `height:clamp(400px,65svh,500px)` to any height from 400 to 560 pixels, such as `height:520px`. What doesn't fit scrolls inside the lesson, and its button always shows.

## For AI agents

People also ask their own AI how your product works. It can read your lessons as text, with their code as it's written: your page's address with `/llms.txt` lists all of them, and a lesson's own address with `.md` at the end is that lesson. There's nothing to turn on.

```text
https://marlowick.zoonk.app/llms.txt
```

## What you learn from it

These plays count in your lesson's numbers, and a small window beside the total says how many there were. Nobody logs in, the lesson leaves no cookie and we don't know who played it, so your own team's plays count too. They're free.

If you hide the lesson, a short line takes its place, with a link to your other lessons.
