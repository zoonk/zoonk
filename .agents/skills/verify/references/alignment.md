# Alignment

What `pnpm verify:pages` and `pnpm verify:alignment` judge about where things sit, how to read a failure, and how a state or a width no load shows gets measured. [Measuring pages](pages.md) has the rest of a page run.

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
- `one-filled` (1): One enabled filled action per surface ([D4](../../zoonk-design/references/craft.md#d4-one-strongest-thing)); a composer's send and a disabled one aren't counted, and buttons with one `data-action-name`, or a practice's answers, count once.
- `column`, `text-column` (1 px): A box passes its column only as [E7](../../zoonk-design/references/craft.md#e7-bleeds-are-declared-equal-and-symmetric) allows; a top-level list, strip or row of marks reaches its column's end; text stays in it.
- `room` (1 px): A bar's note sits as far from its line as its buttons from the note.
- `pinned` (1 px): At the scroll's end, the last row ends above a pinned bottom bar.
- `helper` (smaller): A row's helper is smaller than its title.
- `web-gaps` (6 px): A native screen leaves main's room between two texts that are neighbors on both. It compares an Apple or Android capture with the web's capture of the same page, size, language and text size in the same run (a render named after its test pairs with the run's one web page), so capture main's screen into the folder with `pnpm pr:capture` in the native screen's language. It compares only texts both captures report.

**Not measured fails.** A declared piece promises its parts, so a part the read can't measure (no rows found, no ink or type token read, a transform or zoom, no cap height) is a failing record, never a pass. Make the part measurable; don't remove the declaration. **Discovery leads** print apart and never fail; one you confirm as a fault is fixed together with the declaration that makes it fail next time.

**When you add or change a shared piece:**

- Name its parts with `data-slot` as the table's selectors read them; on Apple, `layoutRow` and `layoutPart` ([measuring the Apple app](apple-layout-capture.md)).
- Declare the piece and the relationships its design holds in `PIECES`. A relationship left out is never measured, so leave one out only with the reason beside it.
- A part name a platform's capture doesn't write yet goes into `ELEMENT_PARTS` (`alignment-capture.mts`); `alignment-validate.test.mts` fails until every writer and the reader agree.
- Never loosen a tolerance, drop a relationship or add an exception to pass. An exception in `EXCEPTIONS` (`alignment-exceptions.mts`) names the rule, piece, scenario (or screen), configuration (left out for all of them) and observed maximum. A categorical failure names its `words` instead (`maxMeasured: null`). Only the user grants one, except a failure the before capture of the same screen has too, which names the open issue tracking its fix (`issue`), and the fix removes it.

**What it can't see:** a state no run reached ([scenarios](#scenarios) reach them); iframes, shadow roots and what only a pseudo-element draws; a lone box inside a page that stops short of its column; a filled control the kit's button variants didn't draw. A capture with nothing declared in it passes, which proves nothing.

## Page rules

These hold on every capture, declared pieces or not, and fail like a relationship: `centered-lines` (centered text that wraps under 1024px, [E9](../../zoonk-design/references/craft.md#e9-start-aligned-or-centered-never-both)), `line-end` (a wrapped line ends with a separator), `lone-word` (a wrapped title, label or button leaves one word alone on its last line), `one-height` (controls side by side in one row differ in height, craft [Z1](../../zoonk-design/references/craft.md#z1-heights-from-the-set-one-height-per-row)) and `cut` (a box clips text or a control outside `HorizontalScroll` and a declared clamp; a picture in a public page's `scene` may run off its poster, but never lie over words). A capture without a rule's measurements fails it as not measured: retake it. A platform recorder may declare a rule it can't read in `notMeasurable`, with its reason; only Apple's `centered-lines`, `line-end`, `lone-word` and `cut` are allowed, and they show as limits without failing.

## Between sizes

Where a line breaks and what a box cuts change with the window's width, so a page that passes at 390 px and 1440 px can end a headline on one word at 1280 px. Each load therefore opens the page in a second window, resizes it through the widths its size stands for and judges every relationship and page rule at each: every 32 px, and the widths most windows have, from 320 px with touch (WCAG's reflow width) and from 1024 px with keys. A fault found there fails like any other and prints the widths it showed at (`laptop keys pt at 1280, 1366 px`): resize a window to one of them to see it.

`pnpm verify:widths` makes only that pass, so it reads a page in seconds. With no path it reads every page in the sitemap, which is every public page in every language; `verify:diff --plan` asks for it when the public site's words or layout change, since a translation moves line breaks on pages nobody opened. Give it paths, and `--email` for a signed-in page, to read other pages the same way.

## Scenarios

`pnpm verify:scenarios --help` reaches named states on `pnpm start` and judges them. The list is `scripts/verify/scenarios/scenarios.mts`: an id the three platforms share (`session.lesson-wait.failed`), its screen, who sees it, its steps in the words a learner sees, the words that prove the state, and its sizes (with a `locale` or a `textScale` where that size matters).

- When you add a branch to a screen (a gate, a limit, a notice, a wait), add its scenario. Choose proof text specific to the state, and set `proofWithin` when the same words appear elsewhere.
- [Scenario fixtures](scenario-fixtures.md) covers study blocks without AI.
- A scenario the run asks for and doesn't reach fails as missing, at each size on its own; one the web can't reach yet (`reach: null`, with the seed it needs) fails the same way, so it can't be skipped unnoticed.
- A **state pair** (`pair`) names two scenarios of one screen whose shared anchors keep their place and size within half a pixel. A placeholder paired with its page (`firstPaint`) keeps what it drew where it was, as [X3](../../zoonk-design/references/craft.md#x3-a-state-change-moves-nothing) asks.
