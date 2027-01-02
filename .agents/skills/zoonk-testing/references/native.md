# Native tests

## The native bar

A screen test in the Apple or Android app breaks whenever the screen's copy or layout changes, while the bugs it would pin turn up in reviews, parity audits and walks on a device. A native test earns its place only by guarding a risk that would hurt a learner and that a check on a device can't see, or can't practically see. Weigh impact, likelihood and cheaper coverage as for E2E, with failure paths counting as much as happy ones. In doubt, cut a screen test and keep a data-layer or race test. A test written to reproduce a bug ships only when it clears this bar.

## Worth a test

- **The shared data layer:** resources and keyed caches, mutations and queued saves, session identity (signing out on unauthorized, dropping a response whose session ended), generation streams and their resume, request counts, private image loading and API error mapping.
- **State machines and races the app owns:** transitions driven by a write, a failure, a session change or responses out of order, such as a purchase, the lesson player's state, a live call or a mock run.
- **Native-only logic:** layout math our code computes (pane splits and fold geometry, checked on the values it returns, not on where a screen's parts land), formatting it does itself (dates, numbers, durations, plurals across locales), parsing and transforms (rich text, sandbox output, chart and music data), and regexes on the device's engine.
- **What the learner made:** answers, drafts, progress or recordings kept across recreation, rotation, folding, process death or a failed save.
- **A thin smoke layer:** every Apple screen opened once on the oldest iOS (`EveryScreenTests`), a few Apple UI tests (a lesson tapped to its end on that iOS, the accessibility audit across the tabs and Statistics, recovery from auth loss on a pushed screen, and a free account reaching the subscription store) and Android device tests only for what the JVM can't run.
- **Checks fed by the source of truth:** tests that fail when fixtures exported from main or core drift, contract tests for hand-written wire models, and the Android lint-check detectors.

## Not worth one

- Screen tests of copy, labels, which notice shows, TalkBack or VoiceOver strings, icons, colors, sizes, pane or fold placement, scroll position, what's expanded or where a tap leads.
- A rule core or the API decides (day state, plan rules, scoring, limits, eligibility) when the app only shows the answer.
- Hand-written JSON fed to the generated API client, which is the contract.
- Framework behavior, static catalogs, config or analytics event names.
- A second test of what another already guards; keep the cheaper.

A wording, layout or styling fix is checked on the device and in on-demand renders, without a permanent test. A picture of a screen is a command ([Android](../../verify/references/android-renders.md#picture-a-screen), [Apple](../../verify/references/apple-layout-capture.md)), never a committed class or a golden.

The lesson player's rules are written once, in the web's `lesson-player-reducer.test.ts`. Its tests save the lessons they play to `lesson-scenarios-native-fixtures.json`, and `LessonScenarioTests` and `LessonScenarioTest` replay them on each app's engine, screen by screen. A changed or new rule gets its test there (`-u` writes the file), never a copy in an app; an action only one app has keeps its test in that app.

## Writing an Apple test

- Write a new test file with Swift Testing, UI tests included: it's the framework Apple builds on. Move an existing XCTest file when a change rewrites much of it.
- A UI test closes the app when it ends (`defer { app.terminate() }`) and before `app.open(url)`, and a scheme that runs UI tests keeps XCTest's automatic screenshots and recordings off. Swift Testing runs a test while XCTest still waits for an app left open, or for a picture or recording it takes on its own, and when that wait times out it cuts the running test's own waits short. To see where a test failed, rerun it with the screen open.
