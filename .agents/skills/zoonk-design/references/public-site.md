# The public site

The homepage, Features and Solutions with their pages, Pricing and the course catalog's public pages (Explore courses, a subject, a course, a chapter, a lesson) are one site: [marketing pages](marketing-pages.md) in the public frame (`PublicPage`), drawn by `apps/main/src/components/public/public-site*.css` and `public-catalog.css`, whose tokens live on the frame's root (`.st`) so no app screen changes with them. A new public page is built from the site's pieces and reads as if it was always there; it never borrows the app's frame, bars, chips or bands.

## The system

- **Paper and ink, one accent.** Text is ink, muted or faint, and space and hairlines set the parts apart. The accent marks only the caret in a box, the headline's highlighted phrase, the node or dot of what is chosen (the tree's example in the box, the current row of a menu or rail), the dot before a page's name and on a margin note, and the focus ring: never a background, a border, a button or a section, since a color spent in a few places is what points at them. The product's own colors appear only inside its pictures. No gradients, tints, glows or colored shadows. Dark mode changes the tokens, never the design.
- **The goal box is the page's one action.** It is the first thing under a page's headline and the last thing on the page (`GoalForm`, through `IndexHero` and `SiteClosing`); a tool's page opens on the tool's own box and still ends on the goal box. For a visitor on Pricing, "Build my plan" leads because they can start without an account. The Free card takes its fill when the goal box leaves the screen. "Subscribe" is outlined and leads to sign-in. The header's button from `lg` and the phone's pinned bar copy it only while none of the page's own is in view (`PageStartMark`, `ShownWhenStartAway`), holding their room while hidden.
- **Only a visitor reads "Start free, no account needed."** The line under a box is `StartFreeNote`, on every page and in the closing band: someone with an account or a guest's session, whose start can ask for one, sees its room empty, and the stem runs through it.
- **The hairline tree hangs from the box** to what a visitor can open or try from there: example goals, a page's groups, a course's first lessons and its outline, a chapter's lessons (`GoalTree`, `TreeLines`). Choosing an example fills the box and moves the accent node to it. On a phone the tree turns into a rail down the start edge, one node per row.
- **The product is shown as pictures in plates** ([below](#product-pictures)): what the learner did, then what they got, joined by a stem.
- **Every page ends on the ink band**, in both color schemes (`PublicPage`'s `closing`, `SiteClosing`): the question again, the goal box white on it so it is the last screen's brightest thing, Zu standing on it in the page's mood with a new learner's white belt, then the footer. Zu appears nowhere else on the site except inside a product picture that really shows him.
- **Layout.** From 64rem a 12-column grid of at most 1200px; under it, one column. Only the laptop layout's hero may center; in one column every text that wraps starts on the column's start edge ([E9](craft.md#e9-start-aligned-or-centered-never-both)).

Reach for a piece by its job: a page's first screen is `IndexHero` (a feature's product at work under it is `Stage`, with its margin notes); the problem the page solves is one `Statement`; a numbered point and its proof are `IdeaSection`, or `Chapter` with a `Scene` of plates; features as links are `FeatureRows`, as cells `CellsSection`; questions are `MarketingQuestions`; the close is `SiteClosing`. A Solutions or Features page is an entry in `marketing-pages.ts` (which feeds the menus, the footer, both index pages, the sitemap and the static params) and one page file.

## Product pictures

- **A real screen, never an imitation.** A picture of the product is the real screen rendered at `/demo/[screen]` and captured as a still, shown in a plate whose ring, radius and shadow are CSS; a course page draws its course's own pieces on the server. So a visitor sees what a learner will meet, and the page ships no product JavaScript. A state the product can really reach gets its own demo state; a scene with nothing real to show has no picture.
- **Captured at its size.** Each plate's still is taken at the width the plate has on a laptop, a tablet and a phone (`PLATES` in `apps/main/src/lib/public/plate-stills.ts`), in every language and scheme, and is never stretched past it: scaled text stops matching the product and blurs.
- **Fresh on each page.** A picture appears on two pages at most and once on a page, so no two pages offer the same proof; Features, the index, may be one of the two.
- **It agrees with the page.** A picture never contradicts the words beside it or the page around it: its subject, course, language and exam are the page's. Prepare an example that matches.
- **Clean edges.** No blank band inside a plate, and no cut that leaves an orphan divider, half a row or a clipped line (a plate's `cut` ends a tall screen above its last line). Plates in a row share a top and a bottom, and a plate's edges sit on the text column at every width.
- **One command.** `pnpm --filter main marketing:stills --base <Main's URL>`, against `ZOONK_NO_AI_SPEND=1 pnpm start main`, regenerates every still with no model call. A new picture is a `PLATES` entry and a run.

## Headlines

A headline sets apart one phrase in the accent (`em`), kept whole on one line and placed so the line breaks carry the emphasis: the highlighted phrase ends a line or stands alone on it. A headline that ends on one word alone is fixed by rewording it, never by balancing its lines, since balancing breaks the phrase where the sentence's meaning doesn't. The wording that holds at every width closes on the highlighted phrase: two or three words a phone's line can hold, the last punctuation inside the tags. A headline that keeps the phrase mid-sentence has two or more words after it. A translation closes on the phrase even where the English doesn't ([translators' style guide](../../../../packages/i18n/.eloqnt/styleguide.md)). A headline that passes `verify:pages` at 1440px can still end on one word at 1280px or 1366px, so read a reworded one there too.

## Catalog pages

Explore courses, a subject's page and a course's, chapter's and lesson's pages are marketing pages in the public frame, made to convince a visitor to start and to be found by search.

- **Static for everyone.** The server renders the same page for every visitor, so it caches and costs nothing to crawl; what differs for a signed-in learner (the header's goal and account menus, "Continue your plan" on a course their plan follows) is swapped in the browser.
- **The list is examples.** Explore courses says its courses are examples of what a plan can be and sends anyone whose subject is missing to the goal box, so nobody reads the catalog as all Zoonk teaches. A subject's page puts an example goal from that subject in its box.
- **A compact outline.** In the Apple and Android apps a course's outline gives each chapter one row (number, title, its lessons on one line as "The Sun · The Moon · Mars") that opens the chapter, whose page lists the lessons one per row; on the web the lessons sit as tight lines under their chapter. A tall row per lesson made the outline several times longer and harder to scan.
- **The crumbs are one line of plain steps** ("Courses / Exams"), never a chip inside them; a subject's tint label stays on the native course hero and the catalog grid (`SubjectLabel`).
- **A course's own pictures.** A course page's pictures come from that course's own lessons and plan; a scene with nothing real for that course has no picture.
- **An exam leads with getting ready.** An exam course's headline is getting ready for the exam, never passing it, and its page shows no test date, countdown or invented score: we don't promise a result, and a plan has no deadline.
- **A title stands alone unless a phrase fits everywhere.** A headline or the box builds a phrase around a course's title ("Learn {course}") only where that phrase is correct for that kind of course in every supported language; otherwise the title stands alone.
- **Built to be found.** One H1 (the name, as in the title), metadata, canonical URLs and structured data; every chapter and lesson link once in the server HTML, a very long outline folding its later chapters behind one button without leaving them out. "Build my plan" links to the course's start page, whose own button creates the plan, so nothing starts from a catalog page.

## Shared parts

- One header and footer on every public page; the footer offers every language by its own name. No email address on a public page: "Ask us" and "Write to us" open Help's form.
- A choice a visitor makes to see the product respond (Pricing's billing period) is a `VariantSwitch`: native radios and CSS, every variant in the HTML, no client code.
- Pricing states the free plan from core's limits and makes the case for subscribing with one picture: a month of study, the free lessons against Plus. No pricing page says how many minutes of calls come with a plan.
