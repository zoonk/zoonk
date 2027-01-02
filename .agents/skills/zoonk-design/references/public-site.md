# The public site

The homepage, Features and Solutions with their pages, Pricing, the course catalog's public pages ([catalog pages](catalog-pages.md)), the pages a shared link opens and the blog are one site: [marketing pages](marketing-pages.md) drawn as a stack of posters, in the look of our [store screenshots](../../zoonk-store-listing/references/pictures.md). `posters.css` in `packages/ui/src/styles` holds the look, `site-frame.css` the header, the goal box and the footer, and `site-pages.css` a first screen, the questions and the phone's menu, scoped to the page's root (`.st`) so no app screen changes with it. The pieces every site of ours draws with are in `@zoonk/ui` (`poster-field`, `poster`, `poster-hero`, `idea-field`, `site-*`); Main's own, with its pictures and links, are in `apps/main/src/components/marketing/poster-art.tsx`. The companies' sites (`apps/brands`, `apps/teams`) and the schools' (`apps/schools`) use the same kit. A new public page is built from them and never borrows the app's frame, bars, chips or bands.

## The system

- **A page is a stack of color fields** (`Field`): each slides over the one before with round shoulders, and what lies on one may hang over the next one's edge, never over its words.
- **Five colors, one job each** (`poster-field.tsx`): blue for goals, plans and exams, mint for talking (the tutor, languages), violet for the Trickster and for work, peach for exploring (maps, courses), sky for doing (lessons, review), with paper between them. A feature, a solution and a subject keep their color everywhere: their page, their poster, their tile in the menus and their share card. Two fields of one color never touch.
- **Two short lines, very large** (`Headline`): one, usually the second, takes the field's accent and answers the other. A few words each: many read only the headlines. One lead under it at most.
- **The product is the decoration.** Real screens lie on the field as cards (`Piece`), tilted 2 to 9 degrees and cropped by the page's edge, one straight or nearly so where it's meant to be read. What a visitor reads closely (prices, a form, an outline) is never tilted.
- **A cast, not a mascot** (`Cast`): Zu reacts to what lies beside him, the other buddies come where a learner picks one, and the Trickster where there's something to beat. A character looks at the content, never covers words or a control, and appears once in a view.
- **Things to touch.** The home page and Hands-on practice have a piece of a real lesson to play: its drawing on the player's own board (`playables/`), loaded only once the page is scrolled near it. A piano does the same for instruments, a tool page's own box for the tool, and a paint mixer for schools (`paint-mixer.tsx`).
- **A lesson's picture is a drawing.** Most lessons teach on one drawing the learner presses and moves, so a picture of a regular lesson shows that. The older tools (a chart, a slider, a worked example) belong only where lessons still use them: a question asked in the box, a learner's own material, and skills played, spoken, written, coded or drawn by hand.
- **Posters open pages** (`Poster`): in a rail they stand like a store's screenshots, in a wall they take a grid. Each has the color and the picture of the page it opens.
- **The goal box is the page's one action,** white on every field. It is first under a headline and last on the page (`HeroGoal`, `SiteClosing`); a tool's page opens on the tool's own box and ends on the goal box. The Personal page opens on "Make your page", and the header and the phone's bar copy it (`PageStartDestination`). A visitor to Pricing needs no account, so "Build my plan" leads and "Subscribe" is outlined; a reader with a session has already started, so there it's the other way round, and a subscriber sees none filled. The header's button from `lg` and the phone's pinned bar copy it only while none of the page's own is in view (`PageStartMark`, `ShownWhenStartAway`), holding their room while hidden.
- **The header wears its page's first color** and turns to paper once the page scrolls. Every page ends on the question again, with Zu standing on the box in a new learner's white belt, then the footer.
- **Dark mode is the same site at night:** the fields deepen, the cards show the app's dark screens, and white stays only on what is a sheet of paper (a mind map, a certificate).

Reach for a piece by its job: a first screen is `SplitHero` (words beside the product) or `CenterHero`; the problem a page solves is one `Say`, two sentences; an idea and its proof are an `IdeaSection`; other pages are `RelatedPosters`; questions are `PublicQuestions`. A Solutions or Features page is an entry in `marketing-pages.ts` (which feeds the menus, the footer, both index pages, the sitemap and the static params), its look in `tones.ts` and one page file. Two pages of one kind never open the same way: what leads is what that page is about.

## Sizes

Whatever is composed (headlines, scenes, cards, the room around them) is sized in `--u`, one pixel of the design at 1440, or at 390 under 64rem, so a composition holds at every width and a tablet gets the phone's, larger. Running text, controls and forms use rem and px, so they never shrink with the window. A scene names each piece's place twice, for the laptop and for the phone. A tall piece on a short field ends at the field's foot (`clip`) or at a line (`cut`).

## Product pictures

- **A real screen.** Capture a reachable product state in the [local studio](../../../../scripts/marketing/studio/): one capture per screen, at a phone's width and three times its pixels, in every language, light and dark (`pieces.ts`). Only the things to touch ship product JavaScript.
- **It agrees with the page.** A picture's subject, course, language and exam are those of the words beside it, and it appears once on a page.
- **A phone only where the page is about the phone.** The download page draws one around whole screens (`Piece`'s `device`); everywhere else a screen is a card.
- **Clean edges.** A capture ends on a whole line (`through`, `part` or `cut` in `pieces.ts`), never on half a row or an orphan divider.
- **One command.** `pnpm --filter studio marketing:stills --base http://127.0.0.1:5199`, against `pnpm --filter studio studio`, regenerates every piece, the lesson tools and the cast with no model call, and `marketing:site-stills --site <brands|schools|teams>` those sites' pictures and share cards; `--piece` and `--locale` narrow it. Set `ZOONK_STILLS_ROOT` to an empty external directory to compare a fresh capture with the checked-in set. `--piece drawings` takes the lessons' drawings without their words, one picture for every language. A new picture is an entry in `pieces.ts` and a run.

## Headlines

The message marks one line in `<em>`: the second, or the first in a language that puts those words there ([translators' style guide](../../../../packages/i18n/.eloqnt/styleguide.md)). It takes a line of its own, so a phrase marked in the middle would break the sentence. Keep each half to two to four words: German and French need about a third more room, and a longer line only makes the type smaller. A headline that ends on one word alone is fixed by rewording it. `pnpm verify:widths` reads a reworded one in every language, at every width a window can have.

## Shared parts

- **The small sites (brands, schools, teams) share one frame** in `packages/ui/src/components`: `SiteFrame`, `SiteMenu`, `SiteFoot`, `SiteAnswers`, `SitePricesField` and `SiteNotFound`. Each site passes its own words, links and pages, so the next one starts from these.
- One header and footer on every public page, with every language in the footer. No email address on a public page: "Ask us" and "Write to us" open Help's form.
- The header has four words: Solutions, Features, Pricing and Download. The phone's menu opens on the same four, its lists closed. Courses and Brands are chips under the Solutions menu's posters (`getSolutionsMenuPages`), and so is the next page a visitor may look for, never a fifth word.
- The way to the apps is `/download`: the stores' own badges (`StoreBadges`), never redrawn or tilted, Apple's first, only the phone's own store on a phone, and a code to scan on a computer. Everything else that offers the app (the footer, the account menu, Settings, search) reads "Get the app" and opens it, except the header's "Download".
- On a phone, `AppBanner` sits over public pages and the app's own, never over a task: Apple's tag draws it in Safari, and we draw it for Android and the iPhone's other browsers. One press on either of its buttons ends it on that phone.
- A choice that changes what a page shows (Pricing's billing period) is a `VariantSwitch`: native radios and CSS, no client code.
- Pricing states the free plan from core's limits and makes the case for subscribing with one picture: a month of study, the free lessons against Plus. No pricing page says how many minutes of calls come with a plan.
