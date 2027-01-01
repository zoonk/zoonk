# A company's look, and its lessons on its own website

Read this before changing what a company's page looks like, how a website is read, a typeface, a piece a company's page draws, or a lesson that plays inside someone else's page.

## The look

- **A company's page wears the company's design.** `brand_sites.look` holds three colors (page, text, button), the same three for dark or null, a button's corner, and a typeface each for titles and text. Null is our own design. `brand_sites.color` fills only the company's mark.
- **It's for what anyone can open:** the company's page, its products, jobs and lessons, a lesson inside its own website, the printed sheet (on white), a shared link's picture (its colors), and samples of these. Sign-in, the claim, a learner's plan, the team's side, zoonk.com and the phone apps stay ours, so nobody mistakes whose account they're in.
- **One function draws it.** `getLookSheet` (`@zoonk/ui/lib/company-look`) turns the look into our theme's own variables, so every shared piece follows. A page of the company's links `/look.css` through `CompanyLook`, and a sample on a screen of ours is a `LookScope`. Never style a piece for one company, or derive a color from a look anywhere else.
- **A piece a company's page draws takes its colors from the theme's variables.** `dark:` follows the visitor's device, and a look may be dark for everyone: where a color differs by day and night, write it as `light-dark()`. A title is `text-title`, `text-section` or `company-title`, which take the company's title typeface.
- **Any three colors stay readable.** Words move toward black or white until they reach 4.5 to 1, a button keeps the words' color people expect when a shade gets it there, and a line too faint to see takes the text's color. A look is never refused for its contrast. A device that asks for more contrast gets our strict colors.
- **The ring on a product's screen never wears the company's color,** since the button it's around does: it takes the text's color, or our teal where the company's button is black or white (`--product-ring`).
- **What means something stays ours:** right, wrong, a warning and a chart's colors come from our light or dark set, by how light the page is. How far someone is (a meter, a done check) is no verdict, so it's drawn with `progress`, which is the company's color on its page and our blue everywhere else.
- **It shows once the company has proven its website,** as its logo does. "Is this you?" shows the colors alone.

## Reading it from the website

- **Once, while the page is made** (`saveWebsiteLook`), with no model. It never fails or delays the page, and never replaces a look that's there. A website that refuses us, or that we aren't sure of, leaves the look null: our design beats a wrong one. The team reads it again into its form, which publishes nothing.
- **The home page alone, in our own browser with everything off:** no scripts, no network, no typefaces, no pictures. Our guarded fetcher hands it the page and its stylesheets (`read-website-look.ts`). Never let a stranger's page run code or reach the network there.
- **A typeface is a stranger's file.** `readFontFile` unpacks it once under one limit and reads only the tables we use, with no library: a check that opens a file apart from what later uses it can be fooled. The file is kept as it came. Anyone gets it from the company's own address while its page wears it, and only its team gets the others.

## A lesson inside the company's own website

- **One plain frame, no script of ours:** `/<language>/embed/<lesson id>` at the company's zoonk.app address, since its own domain stops answering when a plan ends.
- **Anyone may frame that one path, and no other.** Every other page of every app keeps `X-Frame-Options: DENY`. So that page knows nobody: the proxy drops cookies and logins on the way in, and it shows no account, name or setting.
- **It reads as part of the article:** no box around it, no mark of ours, no ✕, no screen after its last one, and it never takes focus or scrolls the page around it. Its own small margin stays, since the company's color is often not the article's.
- **Its plays count apart** (the `embedded_` columns) and are never billed, whoever watches.
