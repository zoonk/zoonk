# Activity renderers

An `activity` step's content is `{ template, prompt, fields, check, data? }` from `@zoonk/core/library/activities` (read its README first). Core owns the content schemas, validation, computed answers and grading. The player only draws templates and reports the learner's answer.

## Files

- `activity-step.tsx`: `ActivityStep`, what the player renders for a step of kind `activity`.
- `activity-renderer.ts`: the types below.
- `activity-registry.ts`: `activityRenderers`, one renderer per template, each in its own chunk. The lesson player loads the chunks of every canvas a lesson draws when it opens (`usePreloadActivityCanvases`), so a step draws its canvas at once instead of a skeleton. Areas with several renderers can keep their entries in an `activity-registry-<area>.ts` file spread into it (`activity-registry-languages.ts`, `activity-registry-music.ts`), typed with `ActivityRendererMap<ids>` so each `load` is checked against its template, so the registry stays readable.
- `<template-in-kebab-case>/<template-in-kebab-case>-activity.tsx`: one folder per template (`formula-model/formula-model-activity.tsx` exports `FormulaModelActivity`), with its helpers and `*.test.ts` for non-trivial pure helpers.
- `_components/`, `_utils/`: building blocks every renderer reuses (see below).

## Which templates exist

Every template in core's catalog has a renderer. `activityRenderers` (`activity-registry.ts`, with the area files `activity-registry-*.ts` spread into it) is typed over `ActivityTemplateId`, so a template added to core doesn't compile until it has a renderer, and the lesson writer can offer the whole catalog.

## ActivityStep

```ts
type ActivityStepProps = {
  content: ActivityStepContent;
  answer: ActivityAnswer | null;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: "answering" | "checked";
  isCorrect: boolean | null;
};
```

It renders, top to bottom: a neutral chip naming what the learner does (its verb's icon and words, no color), the prompt (an `h2`, whose id labels the canvas), the canvas inside `Suspense` with a skeleton (seen only while its chunk is still loading, as when a lesson opens on an activity), the data note (the cited source, or "Example numbers, not real data", drawn whenever the content carries `data`: core decides which templates keep it), and the check area:

- `choice`: the question and the player's option cards under the canvas (number keys pick an option). The canvas is free exploration and never answers.
- `numeric`: the question and a number input. The canvas produces the number as the learner moves (`onAnswerChange({ kind: "numeric", value })`) and the input shows it; typing is the keyboard and screen reader alternative. A renderer may leave the number to the input when drawing it would give the answer away (the area model shows its parts, and the learner adds them; the chart reader marks a span's two readings, and the learner works out the change).
- `interaction`: nothing extra. The canvas end state is the answer: the renderer calls `onAnswerChange` with the template's answer kind (`order`, `assignment`, `selection`, ...) once it's complete, and `null` while it isn't.

The check area always sits under the canvas. A canvas that asks something of its own first (fill the square, then say the share) calls `useCanvasQuestion(true)` while it's asking, and the step holds its question back until it's done. A renderer registered with `answersOnCanvas` (a guess on a scale) is the whole numeric answer itself, so the step draws no number field.

The player keys each screen by its step and round (`use-kept-screens.ts`), so a renderer's view state (a slider's position) starts fresh on a new screen, when a missed question comes back and when a fresher saved answer replaces the one it shows. Seed the learner's work from `answer` when it holds it, so a reopened screen shows what they did. Every screen the learner leaves (Previous, Continue, "Explain first") stays mounted but hidden in React's `<Activity>` while the lesson can still show it, so its view state stays as they left it, checked or not (a code runner's edits beside the output they printed), while its effects stop: keep the learner's work in state, and when an effect's cleanup ends a run, a timer or a sound, reset the state that says it's still going, as `use-rhythm-run.ts` does, or the screen comes back stuck mid-run.

The tools the learner works with their hands (`isHandsOn` in `_utils/hands-on-tools.ts`) have their own rhythm inside a practice:

- **Watch, then do.** `isShownFirst` says which have something to show: the canvas draws once with `preview`, plays it from the bar and says what happened with `TryResult`. The others open on the work, with the problem (`getProblem`) over the bold line.
- **The canvas owns the bar.** `ActivityBarAction` puts the tool's action where Check would be (Run, "Play it"), `ListenAction` and `ListenAgain` its sound, and `useCheckWhenAnswered` sends the answer once it's whole. `answersOnTouch` tools have no action: one touch answers.
- **A miss is a try** (`isMissedTry`): the lesson stays in `answering` and gives the canvas `missed`, and nothing is sent or scored. A tool that finds the miss itself (a run, a step tapped too early) never hands it to the lesson. Either way `TryResult` says why and what to change; a renderer whose own words say it registers `saysMiss`.
- `ToolHand` shows once, before the first touch, what is touched and how. It never rests on the answer.

After the check (`phase: "checked"`) the options and input are read-only, and `ActivityStep` shows the verdict with the check's explanation, the chosen option's reason (plus the right option and its reason after a wrong pick), or the learner's number next to the correct one. The player's own feedback banner should stay out of the way for this kind (inline feedback), since the step already shows it.

## Renderer props

```ts
type ActivityRendererProps<TId extends ActivityTemplateId> = {
  content: ActivityContentFor<TId>;
  answer: ActivityAnswer | null;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: "answering" | "checked";
  expected: ActivityExpected | null;
  labelId: string;
};

type ActivityExpected =
  | { kind: "choice"; optionId: string }
  | { kind: "numeric"; value: number }
  | { kind: "interaction"; answer: ActivityExpectedAnswer };
```

`expected` comes from the same values `checkActivityAnswer` grades with (the correct option, the check's answer that the validator recomputed, or the end state core computes from the fields), never from model-written text. Once checked, the canvas is read-only and draws the expected end state next to the learner's.

A renderer draws the canvas only. It reads `content.check.kind` to know whether it produces the answer, uses `usePracticeState` for work outside the answer (a slider position, partial picks, editor text) so the player's lesson place can restore it, keeps transient effects such as playback local, and keeps the answer controlled through `answer`/`onAnswerChange`.

## Adding a renderer

1. Build `src/activities/<template>/<template>-activity.tsx` exporting a named component typed `(props: ActivityRendererProps<"yourTemplate">) => ReactNode`.
2. Add an entry to `activityRenderers` or its area's `activity-registry-*.ts` file (the registry won't compile without one): `defineActivityRenderer({ badge, load: () => import("./your-template/your-template-activity").then((module) => module.YourTemplateActivity), template })`. Add a badge kind in `_components/activity-badge.tsx` if none fits, and `answersOnCanvas: true` when the canvas's own control is the whole numeric answer.
3. Put non-trivial pure helpers (geometry, scales, simulation, grading preview) in the folder with `*.test.ts` tests. No React component tests: the player's browser tests (`src/_browser-tests/activities*.browser.test.tsx`) play a lesson that contains it.

## Building blocks

- `ActivityCanvas` (the figure the template draws in, labelled by the prompt), `ActivityTextAlternative` (what the canvas shows, in words, for screen readers; keep it current as the state changes), `ActivityCanvasLabel`, `ActivityReadout` (the big live number).
- `ActivitySlider`: label, live value, and what's written under the track (its ends or its stops); keyboard, snapping to the step and a spoken `valueText` come from `@zoonk/ui/components/slider`.
- `ActivityPlot` with `ActivityPlotGridY`, `ActivityPlotAxisX`, `ActivityPlotLine`, `ActivityPlotArea`, `ActivityPlotGuide`, `ActivityPlotDot`, `ActivityPlotBand`, `ActivityPlotLabel`, and `usePlotScales` for custom marks. It measures its width (`useMeasuredWidth` from `@zoonk/ui/hooks/use-measured-width`) so text stays 12px everywhere. `sampleFormula` draws a formula with core's safe evaluator; `niceTicks`/`niceDomain` (`@zoonk/utils/plot-scale`) give round axes, shared with the charts lessons and questions show (`@zoonk/learn/visuals/lesson-visual`).
- `ActivityPlaceHandle` and `usePlacePointer`: something the learner places along an axis, as a slider for keyboards (arrows, Page Up/Down, Home/End) and a drag target with a 44px hit area for pointers, snapping with `snapToStep`.
- `ActivitySelectGrid` and `ActivitySelectGridItem`: tap-to-select toggles with result states.
- `useFormatNumber` (`@zoonk/learn/_utils/use-format-number`: locale-aware numbers with the activity's unit, shared with lesson and question charts), `parseLocalizedNumber` from `@zoonk/utils/localized-number` (typed numbers with a decimal comma or point, shared with session questions).
- **A check moves nothing.** A checked board draws the right state on what is already there (marks, places, color) and keeps its size: a hint or a control that leaves stays `invisible`, and what the check reveals lands in room the board held from the start. The words a check adds (each step's why, a worked solution, a note) go to Explain: register `explain: { load, when }` beside `load`, and build the piece with `ExplainLines` and `ExplainLine`. `check-keeps-place.browser.test.tsx` checks every preview entry, so a new template or mode needs an entry there.
- `in-data-arrives:` runs a check's beat (`animate-draw` on a mark, `animate-dip` on a miss) only as the verdict arrives, never on a reopened answer. `SlideIntoPlace` (`@zoonk/learn/_components/slide-into-place`) slides pieces marked `data-slides` to a new arrangement.
- `ActivityGuessScale` and `ActivityGuessComparison`: a guess placed on a linear or log scale before anything is revealed; once checked, the guess locks and the real value appears on the same scale with the gap shaded, and the comparison says how far off it was ("about 3.5 times too small"). The scale math is in `guess-scale.ts`. `ActivityGuessReveal` puts the scale together with the text alternative for guess-then-reveal templates; the comparison and what explains the value are in the template's Explain piece.
- `seededRandom`, `hashSeed`, `seededShuffle`, `standardNormal` and `binomialCount` (`@zoonk/utils/seeded-random`): simulations seeded by the lesson, so everyone sees the same first run and "Run again" draws a new seed. `useRevealCount` fills a simulation in over about a second, all at once with reduced motion. `svgPoint` (from `activity-place-handle`) turns a pointer event into SVG coordinates for handles that move in two dimensions.
- `ActivityDragDrop` with `useActivityDraggable` and `useActivityDropTarget`: dragging for pointers and touch on top of a tap path (tap an item, then where it goes) that is also the keyboard path. A finger presses and holds an item to lift it, so a swipe over the items still scrolls (keep `touch-manipulation` on them); a drop goes to the target under the pointer. The drag hook's `isClickAfterDrag()` skips the click a drop leaves behind.
- The kit's `SidewaysScroll`: anything in a card that can be wider than the card (a code block, a table, a keyboard in large text) sits in it, so its cut edge fades and nothing covers what scrolls; its `label` names it for the keyboard. A row of symbol buttons is the kit's `HorizontalScroll`, whose arrows sit in the row's own padding.
- Code comes from `@zoonk/learn/code/code-listing`, shared with lessons and questions: `CodeListing` (a colored, numbered program; `toneOf` marks the current or failing line), or `CodeFrame` with `CodeLine`s for lines laid out by hand; `highlightCode` (`@zoonk/learn/code/highlight-code`) colors it by its fence's language. Here, `ActivityCodeLineInput` and `ActivityCodeEditor` (code the learner edits, colored as they type, 16px on phones so iOS doesn't zoom), `ActivitySnippetBar` with `useInsertSnippet` (buttons that type symbols at the cursor).
- `_sandbox/`: runs learner code in the browser only, each language in its own Web Worker started from a data URL, so it has no origin and can't use the learner's session, with network and storage globals removed (`import()` still reaches the network) and a time limit (terminated when it runs out). `runProgram` (JavaScript per run; Python through Pyodide, loaded from jsDelivr when the template appears and kept warm), `runQuery` (SQLite through sql.js, a fresh database per query), `useSandboxRuntime` (starts the download on mount) and `SandboxRunAction`. Their jsDelivr URLs pin the Pyodide and sql.js versions core checks programs with on the server, and `scripts/verify/code-runtimes.test.mts` fails when they differ. JavaScript's `console.log` prints like Node on one line. A language core's `program-languages.ts` marks `runs: "sandbox"` (Java, C++, Go and the rest) runs on our servers instead: `runOnServer` hands it to the host's `runCode` adapter (`POST /v1/code-runs`), nothing loads on the device. Run is the screen's main action (`SandboxRunButton` inside an explanation, where that's Continue): what a run is doing once it takes a moment (`useRunStatus`) and why one didn't come back (`useRunProblem`) read where the result appears.
- `expectedInteraction(expected, kind)`: the expected end state narrowed to the kind a renderer draws. `keyedByPosition`: keys for items that can repeat and never move.
- Sound and music: `useInstrument("piano" | "guitar")` plays sampled instruments (smplr, loaded on first use; samples from its public host) from `SoundEvent`s (`together`, `oneByOne`), and `scheduleClick` draws metronome clicks on the shared audio clock, which a tap starts through `useActivityAudio`. `useActivitySpeech(language)` reads text aloud with generated speech (`useSpokenAudio` from `@zoonk/learn/speech/use-spoken-audio`, never the browser's voice): each speak button shows its own sound loading, playing or failed, one sound at a time; `useSpokenAudio` itself plays sentences in order at any speed. `PianoKeyboard` (one tab stop, arrows move between keys; its octave fits the card on every phone, and scrolls only in large text), `GuitarFretboard` (shows a shape, or takes one fret per string) and `NoteMark` draw instruments; core's `music.ts` spells notes and chords (E♭ in C minor), its `note-names.ts` names them in the learner's language (H in German) and `findGuitarVoicing` finds a playable shape. `ActivitySoundButton`, `ActivitySpeakButton`, `useRovingFocus` and `keepArrowKeys` (a control keeps the arrows so the lesson doesn't change screens).
- `ActivityFormulaChart`, `ActivityOutputReadouts` (with `useReadoutSentences` for the text alternative) and `ActivityModelSliders`: formula models such as calculators and what-if scenarios. The chart draws one output across one slider's range with a dashed "before" curve and the change between them; the readouts show every output, with its value before while a what-if switch is on (a slider's own label and the curve already show a move, so a move gets no note); each slider announces the output it drives. Once a practice check grades the plotted reading, the learner's point and the reading take the verdict's color, and a miss marks the target at the plotted slider's stop nearest the learner's that the check accepts (`practiceTarget`); a reveal is unscored and draws neither. `formula-model.ts` has the starting values, the curves and a y axis that holds every combination of on/off events.
- Money: `useFormatNumber` writes money units ("$", "R$", "€", "USD") in the learner's language's currency format ("$1,000", "US$ 1.000", "1.000 €"), with cents only when a small amount has them (`@zoonk/utils/math-answer`, the same rules as math answers in lessons and sessions).
- `@zoonk/core/library/activities/base-maps/`: the checked base maps `mapExplorer` uses, one generated JSON per map in core's `activityBaseMaps` (`base-maps.ts`), drawn ahead of time by `pnpm --filter @zoonk/core maps:build` (`packages/core/scripts/base-maps/`) from Natural Earth (public domain, through world-atlas and sane-topojson), the US Census Bureau (us-atlas) and simplified historical outlines. Each drawing records its d3 projection, so `projectPlace` puts a place exactly where the shapes are, and `loadBaseMap` loads one map per chunk. To add a map, list it with its areas in core, add its source to `scripts/base-maps/map-sources.ts` and rebuild.
- Enter on a button inside an activity presses that button; the lesson's "Enter checks" shortcut skips it (`use-lesson-keyboard.ts`). From a slider or the page, Enter still checks.

## Rules

- Accessible: every interaction has a keyboard path, visible focus, labels and spoken values, 44px touch targets that don't select their text (see the player README's styling), text of at least 12px, and a text alternative. Nothing is drag only.
- Reduced motion: use `motion-safe:` for transitions, so animations become instant changes.
- Colors: semantic tokens only (`viz-accent`, teal for what the learner moves; `viz-highlight`, amber for a target or a prize, never red; `viz-secondary`, fuchsia for a second series; never blue or violet, which mean the learner's own pick and Brain Power; and their `-soft` fills for data; `success`, `destructive`, `muted-foreground`, `border` for the rest). They follow light and dark on their own. Pictures with natural colors (diagram tones, atoms in the molecule builder) are the exception, with contrast checked for both themes.
- Formulas run through core's expression evaluator, never `eval`. Computed answers come from core's template hooks (`getActivityTemplate(id).computeValue` / `computeExpected`), so the canvas can't disagree with grading.
- Copy through `useExtracted`, no literals in JSX, no em dashes.
