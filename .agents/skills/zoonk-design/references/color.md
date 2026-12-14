# Color

Zoonk is neutral by default and colored on purpose, softly. Neutral tone steps (the page, `card` for a panel, `muted` and `surface-3` for tracks and the row the learner is on) set a page's parts apart; color goes only where it means something, and it means the same thing on every screen. The values live in `packages/ui/src/styles/globals.css` (light, dark and both `prefers-contrast: more` modes). What each token means and where it goes lives in `apps/playground/src/design-system/color.ts`, shown live with every mode's value and contrast at `/design/color` on the Playground URL printed by `pnpm dev`. Read it before giving anything a color; if this file and the module disagree, the module wins, so fix this file.

## One meaning per hue

- **The text color** is the action and the learner's pick: the main action (inverted), focus, and a pick before it's judged (`selected-tint`, a fill as light as `muted`, with the piece's own mark in `selected`). Picks were blue; with progress blue a picked answer looked right before it was checked, so a pick takes the text color and checking always changes it.
- **Blue** (`success`, words in `success-text`) is progress made, up to where the learner is: done (a fill or a check), a right answer, studied, reached, a studied day's ring, a call's stars (progress, not a prize, so never gold), and the learner's place at the edge of their progress (a ring, or a dot with a halo).
- **Pink-red** (`destructive`, `destructive-text`) is wrong or removed: a wrong answer, a destructive action, a one-line inline error.
- **Amber** (`warning`, `warning-text`) is look here: a flag, a suggestion, the one thing to improve. Icons and chips only, never a dot: an amber dot is review and practice.
- **Violet** (`brain`, `brain-text`) is Brain Power and nothing else: every reward amount (a readout's number and a row's value), the missions' track and reward, and on the level page the learner's total and its bar toward the next level. A belt's ten levels are white stripes on the belt's rank bar (`LevelBelt`), not violet: they say which level, not how much Brain Power. Only the next stripe's fill, how close that level is, is violet.
- **A kind's hue** (`kind-*`) says what a thing is, only through `KIND_MARKS` (`KindMark`, `KindDot`, `KindIcon`, `kindFillClass`), where kinds sit side by side in one list. Kinds that do the same job share a hue and differ by icon: going back over what was learned (review, practice, mistakes) is amber, testing what the learner knows (a mock, a challenge) orange. A lesson, the default, is neutral; no kind is green.
- **A subject's hue** comes from one table in `globals.css` through `data-subject` (`getSubject`): `SubjectLabel` (its name on a soft tint) and `SubjectGlyph`, and its line on a course page (`bg-subject`). Never a surface wash, a button, a pick or progress.
- **Activity visuals** (`viz-*`) are three hues for data inside an interactive activity's canvas, never blue or violet. A chart with more series goes on to `viz-series-4` to `viz-series-6` (green, slate and brown, which also step in lightness), then draws the six again open: outlined bars, dashed lines with hollow points. A line's points take a shape per series and bars stand in the legend's order, so color is never the only cue.
- **Identity**: Energy is amber, a belt wears its full colors once reached (the one identity color that stays strong; documented with the tokens; a white belt takes an outline where the page would swallow it), the buddy and the Trickster keep their faces.

Everything else is neutral: titles, body and labels, panels and rows, tabs, navigation and its icons (the sidebar included), a goal's letter mark, and data that is none of the above (minutes, counts, dates, a subject's share of an exam, a timer).

## Rules

- **Soft, never alone.** Colored marks, icons, tints and colored words stay soft in the regular theme; the deeper, strict values belong only to `prefers-contrast: more`. Every colored mark has a word, a shape or screen-reader text that says the same, so a soft mark loses no meaning.
- **A tint belongs on something whose color is its meaning**: a checked answer under its ring, a plan diff's line, a flag's chip, a subject's label, an earned reward. Never on a button, a section, a heading or a band. The public site has its own colors ([the public site](public-site.md#the-system)).
- **Checking changes a pick's color**: picked in the text color, then blue when right or pink-red when wrong, with no word beside it (the color and the verdict say it; a screen reader hears "Correct"); a guess goes back to neutral and says "Your guess". A set of toggles where many may be on takes the same fill, with a check and ink label on, a quiet label off; keyboard focus is a separate soft ring, so a focused pick shows both. A tile with no mark of its own (an activity's select grid, such as a chart's spans to measure) takes a 1px line in `selected` on its fill as that mark: without it, a picked tile reads weaker than the outlined ones around it.
- **A place shows once per view where it can**, in progress's blue as an outline or a dot with a halo, never a fill (a fill is done): the set's stop in progress as a ring, the current phase's band ringed, the next chapter's dot with a halo; its row keeps the neutral highlight.
- **A plan change is neutral.** `PlanEffectDiff` shows the lessons a content change adds and takes out as signed counts and the topics they're from, in the text and muted colors: more or fewer lessons is neither good nor bad news. A worked answer's diff keeps right and wrong.
- **A day without study is the plain empty ring**, on Today, the week's screen and the logbook alike: never dashed, tinted or labeled.
- **Done reads the same in every list**: one blue check (`DoneMark`) in the row's mark, the name never struck through and muted in a list of work to get through. A list of one kind shows state (`StatusMark`), not kind.
- **Missions**: one row (`MissionsRow`: the ring and "1 of 3"), its sheet listing the three, each mission with its kind's icon until it's done; the ring's arcs, the track and the mark on the queue row a mission opens are violet, and the buddy's ring closes in violet as they're done.
- **Result marks carry the color of the fact**: right answers blue, Brain Power violet, Energy amber, and time neutral. Brain Power's number stays violet.
- **Special moments may be louder, never different**: a solid fill and a short motion when something is earned (a mission done, Brain Power earned, a level), each once, never on load, with a calm reduced-motion version (`/design/moments`; the motion itself: [zoonk-motion](../../zoonk-motion/SKILL.md)).
- **Tint in sRGB**: `color-mix(in srgb, …)`, Tailwind's `/15` opacity or relative color. Mixing in oklch against a see-through black (`--border` is `oklch(0 0 0 / 7%)`) pulls the hue toward red.
- **One source per meaning**: a kind's color and icon only from `KIND_MARKS`, a subject's only from the hue table, Brain Power's only from `brain`; a new meaning gets a token, its light, dark and more-contrast values, and its row in `apps/playground/src/design-system/color.ts`. No screen spells a palette class (`text-emerald-600`, `bg-blue-500`) or an arbitrary hex.

## Hierarchy without color

- **The main action is the strongest thing on a screen**: inverted, one per area. Secondary actions are outline, tertiary ghost; a link inside a sentence stands out by its weight, in the text color.
- **Three text steps**: `foreground` for titles and body, `muted-foreground` for supporting lines, meta, trailing numbers and a readout's unit, `faint` for eyebrows, list numbers and axis labels. All three are AA on every surface they sit on, in every mode. With more contrast asked for, the quiet two stay grays a step from `foreground`, so a field's example never looks typed.
- **Weight and size before color**: titles, not labels (`PageSectionTitle`, `text-section`), a readout's big number, then the quiet steps. Three levels of type in a block at most.
- **Group with spacing and hairlines** before adding a container; a panel holds one self-contained thing. In light the page and panels are both white and a panel reads by its hairline; in dark a panel is a step lighter than the page.

## Contrast

- Neutral text is AA (4.5:1) on every surface it sits on, in every mode, and AAA (7:1) with more contrast asked for. That's why the more-contrast fills under quiet words (`muted`, `surface-3`, `selected-tint`) stay close to the page: a lighter fill in dark, or a darker one in light, leaves no gray between 7:1 and the text color. A disabled control is the exception: its words are the muted step on `secondary`, AA but under 7:1 in dark, so its box stands out from the surface behind it.
- Colored words are AA (4.5:1) on every surface they sit on, bare or under any color's tint, in every mode, so a tint can take any hue and sit on `muted` without a new check. That holds because a tint under words is at most a fifth of a color (dark's destructive button hover takes 30%, checked on its own) and is made of the plain role (`success`, `destructive`), never a `-text` role. Words on a solid color are checked one by one: the earned reward's chip is `brain-text` under the page's color, since the page's color on `brain` is under AA. Marks may sit under 3:1, which is why color is never the only cue. With more contrast asked for, colored words are 7:1 on the plain surfaces.
- The design system's color page measures every token in every mode; check new pairs there instead of copying ratios into documents.
- With more contrast asked for, a field's line is already the text color at rest, so focus shows by thickness: a band at least 2px wide whose pixels change by 3:1 or more (WCAG 2.4.13), such as the app's 3px field ring.

## Native apps

Apple and Android take the same values as the web, generated from `globals.css` in all four modes: `pnpm palette` writes the iOS colorsets (light, dark and both Increase Contrast appearances) and Android's four schemes, sharing the math in `scripts/theme/`, whose tests fail when a committed output drifts from `globals.css` or a text role drops under its minimum: neutral or colored on the surfaces, colored on any color's tint up to a fifth over any surface, and the few fills past that (the earned reward's chip, dark's destructive hover, a SQL result's NULL). Run it after changing a color in `globals.css`. Increase Contrast on iOS and a contrast level of 0.5 or more on Android pick the `prefers-contrast: more` values, so the browser and the app change together.

- **The same roles, the same split.** Neutrals (the page, `card`, `muted`, `surface-3`, `border`, `input`, the three text steps) and every meaning above are roles in each app. A mark, fill or icon takes the base role (`success`) and words take its `-text` role, as on the web.
- **The tint is ink** (`primary`): Apple's `AccentColor` and Android's Material `primary`, so the main action, links, the selected tab and checked controls are ink. Apple's toggles are the exception and take `success`: their knob is always white, so an ink switch hides it in dark mode.
- **No platform colors in content.** Content never uses iOS's `.secondary`, `.tertiary`, system grays, fills or hues, or Android's wallpaper dynamic color: they'd lose the meanings, and light mode's `.secondary` is under AA on white. System colors stay inside the chrome the system draws (bars, alerts, menus, pickers, the keyboard).

The [Apple](../../apple-human-interface-guidelines/references/design-system.md#color-roles) and [Android](../../android-material-guidelines/references/design-system.md#color-roles) mappings name each role in code.

## Sources

- Zoonk's palette: soft colors, no green, pink errors, strict contrast only under `prefers-contrast: more`, a neutral sidebar, a few louder moments.
- Dieter Rams and Dietrich Lubs's Braun ET66: a quiet body where color marks only the keys with a different job ([Core77](https://www.core77.com/posts/24935/braun-re-issuing-classic-et66-calculator-24935)).
- Linear, "Behind the latest design refresh" (2026): navigation "should recede"; "Don't compete for attention you haven't earned" ([article](https://linear.app/now/behind-the-latest-design-refresh)).
- Vercel Geist: gray by default for text, icons, fills, borders and dividers; Background 2 used sparingly ([Geist colors](https://vercel.com/geist/colors)).
- Apple Human Interface Guidelines: "Avoid using the same color to mean different things" ([Color](https://developer.apple.com/design/human-interface-guidelines/color)).
- Material 3 color contrast levels ([Material](https://m3.material.io/foundations/designing/color-contrast)).
