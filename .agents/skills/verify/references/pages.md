# Measuring pages

`pnpm verify:pages --help` lists every flag and every file a run writes. This page says which run to make, how to read what it reports and what usually fixes each failure.

## Run it

| Where                      | Command                                                                        |
| -------------------------- | ------------------------------------------------------------------------------ |
| `pnpm start`               | `pnpm verify:pages --email <persona>@zoonk.test /today /plan`                  |
| Speed work on `pnpm start` | `pnpm verify:pages --email <persona>@zoonk.test --throttle --nav /today /plan` |
| A page anyone can open     | Leave out `--email`                                                            |
| Another checkout's server  | `pnpm verify:pages --checkout <its path> --email <persona>@zoonk.test /today`  |
| Fixing one failure         | Add `--viewports phone,laptop --schemes light --failures`                      |

- To compare with the base, `pnpm pr:prove --measure <paths> --email <persona>@zoonk.test` builds and measures the base in a checkout of its own, then this branch with the base's run as its `--baseline`; `--pages="--throttle --nav"` passes both runs more flags ([capturing screens](../../zoonk-commit/references/capture.md)).
- `--throttle` is what "instant on slower devices" means; use it on production builds. A throttled phone hydrates seconds after its first paint, so a bug that needs a fast hydration (a script and React racing for one element) shows only without it: run `--nav` once unthrottled too.
- For a change to loads, links or prefetching, run `--nav --no-prefetch` and `--nav --early` once each: they're the bad days a prefetched walk never shows. A tap before hydration reloads the whole page.
- Run `--press` on every page a change touches before a PR ([presses](presses.md)).
- `--queries`: start the server with a fresh log path each time (`ZOONK_QUERY_LOG=$PWD/tmp/verify/queries.jsonl pnpm start main`). Compare database time and repeated reads between runs, not statement counts; database time swings with whatever else uses Postgres, so compare back to back on a quiet machine. Database numbers read as unavailable until the server has opened the log.
- Narrow the run while you fix, then run every screen once at the end.
- The seed's personas (such as `v2-stocks@zoonk.test`, in `packages/db/src/prisma/seed/learners/personas`) are shared: only read with them. A walk that changes a learner's state uses your own `pnpm dev:persona` copy.

### On GitHub

When the report says the machine was busy, measure on a runner of its own: `gh workflow run measure-pages.yml --ref <pushed branch> -f paths="/today /plan" -f email=<persona>@zoonk.test` (`-f app=api` or `-f app=admin` for those apps). It seeds the learners, builds and measures `main` (`-f base=<ref>` picks another, `-f base=none` skips it), then builds and measures the branch with `main`'s run as its `--baseline`, in three to five minutes. `-f email=none` measures signed out, `-f flags=none` every default viewport and scheme, and custom flags replace `--viewports phone,laptop --schemes light` (`-f flags="--throttle --nav"`). The run's summary has both reports and `gh run download <run id>` saves them with their screenshots. It fails only when it couldn't measure the branch; its CPU is slower than a laptop's, so read its timings against `main`'s, not against the lines.

## Read a result

- A **fail** is fixed, or left only with the reason in your report. A **look at** is opened and fixed or explained. A **craft lead** carries its rule's id from zoonk-design's [craft reference](../../zoonk-design/references/craft.md): fix it, or name the [deliberate choice](../../zoonk-design/references/craft.md#deliberate-choices) it is. Each finding's message says the line it crossed; the lines live in `BUDGETS` (`scripts/verify/checks.mts`), and changing one is a product decision, proposed with evidence.
- Open each page's `screens.png` and `paints.png` whether the run passed or not, then a full screenshot where something looks off.
- Speed, late changes and prefetching are judged only on a production build: a dev server compiles on demand, streams without prefetching and shows loading states learners never see.
- Past three runnable tasks per core the report marks speed, memory and regression findings inconclusive. **Main-thread work** (the page's CPU time from DevTools' thread clock), counts, bytes and errors still hold: compare main-thread work when timings are noisy.
- Hard loads and taps paint the static shell immediately, with skeletons where content streams; a skeleton is measured, never failed, and draws only what it can place ([X3](../../zoonk-design/references/craft.md#x3-a-state-change-moves-nothing)). Never hold paint to hide loading UI; keep private cached prefetches.
- **FCP** is the initial response; **shell words** the words the first paint shows in the main region; **content** the first frame whose main region has no skeleton and nearly all its final words (on a hard load it trails the shell by at least 300 ms when the content streams after it, React's reveal window). A tap's **response** is its first change on screen, its **content** the same frame rule after the new URL, and **from prefetch** whether the page showed, with nearly all its final words, while the tap's own request for it was held back (for up to 1 s): Next sends that request on every tap, even when the prefetch already drew the page, so a sent request proves nothing, and a tap that waited reads up to 1 s slower than it was. **Links live** is a load's first prefetch: before it, a tap reloads the whole page. Blank detection samples visible text, graphics and skeletons, so check the filmstrips too.

## What it judges

- **Uncaught error, console error**: A real bug, a hydration mismatch (dates, `Math.random`, browser-only values rendered differently on the server) or a missing translation.
- **Failed response or request**: A broken route, asset or API call. Aborted prefetches and Vercel's `/_vercel/` scripts outside Vercel are left out.
- **POST without a click**: A Server Action or POST before a tap, named from the build's manifest. A read costs a round trip after paint; a write or a model call on load breaks the rule that only a learner's click starts work.
- **Client data fetch**: Data the server could have rendered with the page: read it in a Server Component through `@zoonk/core`.
- **Layout shift**: Names each element that moved. Reserve the space from the first paint, render the content with the page instead of after hydration, or put late UI where it pushes nothing.
- **Late change, never settled**: Something changed after the page looked done (client-only UI after hydration, a client fetch, a late image, an animation), or keeps changing (a poll, a loop, an endless animation). Open the frames.
- **Blocking time**: Long main-thread tasks after first paint, counted until the page settled: too much JS or hydration work, or heavy work in an effect.
- **LCP, content, FCP**: Large HTML or JS, render-blocking work, or content waiting on data. Compare the KB column; `next-bundle-optimizer`.
- **Server CPU**: The Next.js process behind the URL only, after a warm-up load, prefetches included: work done on read that belongs on write, or repeated reads.
- **Not prefetched, navigation, tap response, tap content, prefetch**: The tap waited on the network: a `<Link prefetch={false}>`, a plain `<a>`, a read outside a cache, or a link that prefetches only the static shell (`apps/main/AGENTS.md`, `next-partial-prefetching-optimizer`). A tap that shows nothing needs its own pressed or busy state (a tab marks itself with `useLinkStatus`). A `full page load` lead is a tap that loaded a new document.
- **Flash**: A boundary that suspends again after it showed, a key that remounts the page, or a client fetch that replaces server content.
- **Shell words**: The shell draws only bars: put the page's static words (title, labels, placeholders) in it.
- **Payload**: Client components receive more than they draw, twice in the HTML and in every prefetch: pass only what they show.
- **Exposure**: A missing ownership check, or a learner's data in a cache shared between learners (`"use cache"` without `private`). A first name alone isn't checked, since public lessons use names too.
- **Memory**: A listener, timer, subscription or cache that outlives its page; caches that fill and level off don't count. Confirm with heap snapshots before and after a lap in DevTools.
- **Regression**: Compared screen by screen against a baseline with the same throttling. Measure base and change back to back; to know the noise, run one build twice first (an A/A pair).
- **Words**: Leads from zoonk-design's Words budget, never failures: would a learner miss the line? The report's footnote defines each count; long-form pages get only the button lead, marketing pages none.
- **Craft: edges (E1, E2, E3), icon beside text (E5)**: `E2` is usually an icon alone in a button whose padding moves its ink off the title's edge, or one lined up with the text's box instead of its letters; `E3` includes a trailing chevron, whose ink ends about 5 px inside its box. For E5, the row aligns tops where it meant centers, or the text's line height isn't the row's.
- **Craft: corners (H1, H3), control heights (Z1), gaps (S1, S2), padding (S4)**: A literal radius, a chip's `rounded-sm` on a button or panel, or `rounded-full` on a wide control (use the role's radius, `RADII` in the playground's `shape.ts`); a size outside `Button`'s, such as a `size-8` icon button; a `gap-2.5` or a margin on one child of a stack with a gap; `px-4 py-3` on a card. Give a row one height and a panel one padding.
- **Craft: type sizes (T1), icons (I2, I3)**: A size set outside `TYPE_ROLES` and `packages/ui` (an app, `learn`, `player`, a `text-[…]`); `size-[18px]` or a `strokeWidth` on a Lucide icon (use `ICON_RULES`' sizes).
- **Craft: a state change (X3)**: A hint or error that appears where nothing held its place, a label that changes width ("Saving…"), a heavier border or weight on hover or selection, a larger spinner, a picture with no reserved size. Hold the space from the first frame. A fold, tab or search moving what's under it is what it's for. The walk aborts every write and swallows each press's click, so a step whose write was aborted says so.
- `E8 page top`, `E8 page tops across pages`, `E8 named back link`: The page set its own room above the title or drew its top without `PageTop`; across pages, give the run every page that should match. A bare chevron back link names the page it goes to.
- `R2 main action pinned`, `R2 primary action in page`, `R3 eyebrow piece`, `R4 one subscription gate`: The main action belongs in `BottomBar`, and any other filled button there steps down to outline; a hand-made line over a title is drawn with `Eyebrow` or removed; the subscription gate shows once, in the feature's place.
- `Behavior: sidebar key`, `Enter`, `Escape`, `radio arrows`, `keycaps`: A sidebar without `SidebarToggle`, a main action without `EnterButton` (or two on one screen), a key bound to a hidden control or a task without `TaskClose`, options without `AnswerOptionGroup`, a keycap drawn by hand. The keys come from the measured checkout's `packages/ui/src/lib/shortcuts.ts`; craft's [behavior](../../zoonk-design/references/craft.md#behavior) rules say what each does.
- `Behavior: panels`, `panel piece`, `B4 phone sheets`, `B4 overlay dim`, `B4 sheet footer edge`: A panel built by hand instead of the overlay piece (`scripts/verify/overlays.mts` lists the hooks), a backdrop or footer with its own color, padding or border (`DrawerFooter`). On a phone what opens over a page is a bottom sheet; on a computer a centered dialog. The walk closes panels with Esc only: press ✕ and tap outside yourself.
- `Walk: action incomplete`: The state it would have shown wasn't measured: reach it by hand.
- **Cut off, horizontal overflow**: The learner may need what's hidden: let it wrap, give it room or show it elsewhere. Overflow names the outermost elements sticking out: a fixed width, a long unbroken word, a row that doesn't wrap.
- **Neutral text contrast**: Neutral text meets AA in every look; colored marks are soft by design and strict only with more contrast. Never darken a soft color to pass.
- **Slow query, repeated query, large result, no index**: A scan, sort or join over more rows than the page needs (read its plan with `EXPLAIN ANALYZE`), one read per item or a fact not shared within the request (React `cache`, one capability), an unbounded list, or a filter with no index whose leading columns match it. Plans are read with sequential scans off, so they hold on a small local database.
- **Accessibility**: The same axe rules the player's browser tests apply (`packages/testing/src/accessibility`), plus a 44 px tap target, on a device asking for more contrast.

## Alignment

Alignment is measured, not looked at. Every load reads the shared pieces `scripts/verify/alignment-table.mts` declares and checks how their parts line up; failures come only from those declarations. The run prints the verdict as its last line, and a `FAIL` fails it. `pnpm verify:alignment --help` judges saved captures from any platform the same way.

**Read a failure** by its three parts: the rule and the piece (`end-edge`, `plan-roadmap`), where it showed (screen, size, pointer, rows), and the number against its tolerance (`[28 px]`). Each fault prints once with its instances under it. When something holds room and draws nothing (an empty slot, a hidden button), the finding names it: that element is usually the fault. Fix it in the piece, so every screen gets the fix.

Each relationship, with its tolerance:

- `label-start`, `lead-start` (1 px): Every label (or lead) of a group starts on one edge, read by its ink.
- `mark-axis` (1 px): Every mark of a group is centered on one vertical line.
- `end-edge` (1 px): A row's last drawn part ends on the group's end edge, by ink.
- `gap` (1 px): Two drawn neighbors are the gap the piece lays out apart.
- `even` (1 px): Siblings of one kind side by side share a top and a height ([E6](../../zoonk-design/references/craft.md#e6-one-line-one-middle)).
- `type` (exact): Every part of one role uses one type token; values compare only where they hold figures.
- `line` (0.5 px × text): One line of a row, as [E5](../../zoonk-design/references/craft.md#e5-an-icon-and-its-text-share-a-line) and [E6](../../zoonk-design/references/craft.md#e6-one-line-one-middle) place each part; a part read by its ink gets half a device pixel more.
- `one-filled` (1): One enabled filled action per surface ([D4](../../zoonk-design/references/craft.md#d4-one-strongest-thing)); a composer's send and a disabled one aren't counted, and buttons with one `data-action-name` count once.
- `column`, `text-column` (1 px): A box passes its column only as [E7](../../zoonk-design/references/craft.md#e7-bleeds-are-declared-equal-and-symmetric) allows; a top-level list, strip or row of marks reaches its column's end; text stays in it.
- `room` (1 px): A bar's note sits as far from its line as its buttons from the note.
- `pinned` (1 px): At the scroll's end, the last row ends above a pinned bottom bar.
- `helper` (smaller): A row's helper is smaller than its title.

**Not measured fails.** A declared piece promises its parts, so a part the read can't measure (no rows found, no ink or type token read, a transform or zoom, no cap height) is a failing record, never a pass. Make the part measurable; don't remove the declaration. **Discovery leads** print apart and never fail; one you confirm as a fault is fixed together with the declaration that makes it fail next time.

**When you add or change a shared piece:**

- Name its parts with `data-slot` as the table's selectors read them; on Apple, `layoutRow` and `layoutPart` ([measuring the Apple app](apple-layout-capture.md)).
- Declare the piece and the relationships its design holds in `PIECES`. A relationship left out is never measured, so leave one out only with the reason beside it.
- A part name a platform's capture doesn't write yet goes into `ELEMENT_PARTS` (`alignment-capture.mts`); `alignment-validate.test.mts` fails until every writer and the reader agree.
- Never loosen a tolerance, drop a relationship or add an exception to pass. An exception in `EXCEPTIONS` (`alignment-exceptions.mts`) names the rule, piece, scenario (or screen), configuration and observed maximum. A categorical failure names its `words` instead (`maxMeasured: null`). Only the user grants one, except a failure the before capture of the same screen has too, which names the open issue tracking its fix (`issue`), and the fix removes it.

**What it can't see:** a state no run reached ([scenarios](#scenarios) reach them); iframes, shadow roots and what only a pseudo-element draws; a lone box inside a page that stops short of its column; a filled control the kit's button variants didn't draw. A capture with nothing declared in it passes, which proves nothing.

### Page rules

These hold on every capture, declared pieces or not, and fail like a relationship: `centered-lines` (centered text that wraps under 1024px, [E9](../../zoonk-design/references/craft.md#e9-start-aligned-or-centered-never-both)), `line-end` (a wrapped line ends with a separator), `lone-word` (a wrapped title, label or button leaves one word alone on its last line), `one-height` (controls side by side in one row differ in height, craft [Z1](../../zoonk-design/references/craft.md#z1-heights-from-the-set-one-height-per-row)) and `cut` (a box clips text or a control outside `HorizontalScroll` and a declared clamp). A capture without a rule's measurements fails it as not measured: retake it. A platform recorder may declare a rule it can't read in `notMeasurable`, with its reason; only Apple's `centered-lines`, `line-end`, `lone-word` and `cut` are allowed, and they show as limits without failing.

### Scenarios

`pnpm verify:scenarios --help` reaches named states on `pnpm start` and judges them. The list is `scripts/verify/scenarios/scenarios.mts`: an id the three platforms share (`session.lesson-wait.failed`), its screen, who sees it, its steps in the words a learner sees, the words that prove the state, and its sizes (with a `locale` or a `textScale` where that size matters).

- When you add a branch to a screen (a gate, a limit, a notice, a wait), add its scenario. Choose proof text specific to the state, and set `proofWithin` when the same words appear elsewhere.
- [Scenario fixtures](scenario-fixtures.md) describes how to reach the study-set states without AI.
- A scenario the run asks for and doesn't reach fails as missing, at each size on its own; one the web can't reach yet (`reach: null`, with the seed it needs) fails the same way, so it can't be skipped unnoticed.
- A **state pair** (`pair`) names two scenarios of one screen whose shared anchors keep their place and size within half a pixel. A placeholder paired with its page (`firstPaint`) keeps what it drew where it was, as [X3](../../zoonk-design/references/craft.md#x3-a-state-change-moves-nothing) asks.

## What it can't tell you

- **Whether the change does what it should.** It loads pages; it doesn't use them. Section 3 of the skill does.
- **Responsiveness to a real tap (INP), re-renders and Suspense boundaries.** Drive the interaction, then use `agent-browser` (`vitals`, `react renders start|stop`, `react suspense`) or a DevTools performance trace.
- **Where one request's server time goes,** on a page or an API route. On `pnpm dev`, load it twice (the first load compiles), then from the app's folder run `TURBOPACK=1 pnpm exec next experimental-request-insights list --route /plan` and `get <id>` (Next 16.5's CLI reads the config as webpack's without it), or call `get_request_insights` on `/_next/mcp`. It times the proxy, loading, metadata, rendering and each `fetch`, but no database read: a gap before the shell is data, which `--queries` names. Judge the fix with this report on `pnpm start`.
- **What a press that saves would show,** and **screens behind a tap** (a lesson's end, a result after an answer): walk them on your own persona copy, or reach them with a [scenario](#scenarios).
- **Taste.** It measures some of craft at load in the first color scheme, plus X3's walk; you look at every screenshot, and an agent that didn't build the screen does the [craft read](../../zoonk-design/references/checks.md#the-craft-read).
- **Field data.** These are lab numbers on this machine: compare before and after on the same setup.

## Compare shared roles

`--roles` saves comparison sheets of `page-top`, `back-link`, `bottom-bar`, `overlay`, `subscription-gate`, `empty`, `eyebrow`, `tabs` and `list-tail`, each found by its piece's `data-slot`, at phone and laptop sizes. Yellow cells are differences to read, not failures; a missing slot is stated, not a pass. Gaps and glyphs are CSS boxes, not ink, so the sheets don't settle a chevron's ink gap, gate timing or a bar docking over tabs. The leads that read the same hooks (`E8`, `R2`, `R3`, `R4`) run on every load.

## Checks on the source

Some of the same rules fail `pnpm lint` before a page is measured, each with its fix in the message, and `.oxlintrc.json` turns one off only in the file that owns the piece: `zoonk/no-page-top-spacing`, `zoonk/no-plus-badge`, `zoonk/one-glyph-button`, `zoonk/no-hand-made-format`, `zoonk/no-hand-made-fold`, `zoonk/no-hand-made-panel`, `zoonk/no-hand-placed-icon-button`, `zoonk/one-answer-option`, `zoonk/one-question-action-bar` and `zoonk/shortcut-keys`. A way around one that lint can't read (a title pushed down another way) is what the page checks measure.

The native apps hold the date and duration rule too: `make -C apps/apple formatting-check` and Android lint's `CentralizedFormatting`, both warnings until the screens that still format their own move (`FORMATTING_SEVERITY`, `apps/android/lint.xml`).

`pnpm verify:catalog` checks every English string in the web's, Apple's and Android's catalogs (CI runs it); the phrases, and which platforms each fails, are in `scripts/verify/rules/catalog.mts`.
