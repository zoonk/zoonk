---
name: zoonk-app-release
description: Use when sending the Zoonk iPhone and Android apps to the App Store and Google Play (a release the user asked for, an urgent app fix, a build a store refused), or when retiring old app versions by raising `oldest`.
---

# App releases

The apps go out only when the owner asks: nothing schedules an app release, so never add a task that starts one. You pick a stable release ([zoonk-release](../zoonk-release/SKILL.md)) and build both apps from it, which puts them in TestFlight and Play's internal testing ([apps-build.yml](../../../.github/workflows/apps-build.yml)). Then you test both builds and write what's new. Then [apps-submit.yml](../../../.github/workflows/apps-submit.yml) sends those exact builds to review once the owner approves, and each goes live for everyone when its store approves it. Nothing is built again. No release waits for store pictures: they [go up on their own](../zoonk-store-listing/references/consoles.md#app-store-pictures), and the App Store page keeps its current ones until then.

The approval is the owner's click. Never approve, refuse or work around it, whoever's login you use: the command guard blocks the calls it knows, and the rule covers the rest.

A release's numbers come from its tag: `v2.14.0` is version 2.14.0, build 2014000, in both stores. A build that turns out bad is never rebuilt under the same version: publish a new release.

## 1. Pick the release and build it

Take the newest stable release. When this task published it, start the build in the same minute, while the website still deploys. The iPhone app is only packaged when main has already compiled that commit ([store builds](../../../apps/apple/setup.md#store-builds)). Submitting waits for the Production Release run to pass. The last release each store got is its newest `ios-v*` or `android-v*` tag (`git ls-remote origin 'refs/tags/ios-v*' 'refs/tags/android-v*'`). Submit only the apps with a change learners get since then, under `apps/apple` or `apps/android`. When neither has one, tell the owner and stop.

Build it with `gh workflow run apps-build.yml --ref <tag>`. No release builds the apps by itself. Start testing the iPhone app once the `ios-processed` job passed. The `ios-tests` jobs open every screen on the oldest iOS we support and on the newest meanwhile, and `apps-submit.yml` refuses the iPhone app until they pass: when one fails on the app, fix it on `main` and take the next release. Android doesn't wait for either. A failed job is investigated from its log. Running it again uploads nothing to a store that already has the build. While Google is reviewing a version, the run passes with a warning and no Android build, because any upload, even for testers, would cancel that review. Run it again once the review ends. Until then, that release is the iPhone app's alone: skip Android in the steps below.

## 2. Test both builds

Testing on a machine other agents share: run `pnpm release:first` before you start, put `ZOONK_QUEUE_TICKET=release` before each of the release's own heavy commands, and run `pnpm release:first --done` as soon as the last device check ends, before you write it up ([a release goes first](../../guides/shared-machine.md#heavy-jobs-take-turns)).

Install the store's own copy, never a local build: the iPhone app from TestFlight (an iPhone, or an Apple silicon Mac), the Android app from Play's internal testing (a phone, or an emulator with Google Play). Check that the version and build are the ones you picked. Install over the version learners have now, so you see what updating does to them.

In each, with a test learner: open the app still signed in, play a lesson to its end, open Learn, Full plan and Practice, and try what this version changed. Then look for new crashes of that version in Sentry (`zoonk-ios`, `zoonk-android`): a phone's or a Mac's are under the environment `production`, a simulator's or an emulator's under `release-test`, with those of Play's robots that run on emulators.

Learners also install the iPhone app on Apple silicon Macs, where a screen that works on an iPhone can close the app. So whichever device you tested on, open a lesson and its “…” menu, close it and open Settings in TestFlight's copy on a Mac too.

A build can work on a new system and crash on an old one. So also play a language lesson and one from another subject to their end, answering every question, on the oldest system each app supports: iOS (`IPHONEOS_DEPLOYMENT_TARGET`) and Android (`MIN_SDK`). Without a phone that old, build the same tag for [a simulator](../../../apps/apple/setup.md) and [an emulator](../../../apps/android/setup.md) with that system, then look for its crashes under `release-test`. A simulator still isn't an iPhone, so a real one on that iOS opens the build before the approval ([step 4](#4-submit-and-hand-over-the-click)).

A build that fails isn't submitted: fix it on `main` and take the next release.

## 3. Write what's new

Say what a learner gets in this app since the version its store has, from the releases' notes and the app changes behind them. Two or three plain sentences, the most useful first, by [the listing's words](../zoonk-store-listing/references/words.md). Leave out changes only the web has, and never name one store or its phones in the other's note.

Write one file outside the repository, with every language each store lists (the folders of [Apple's](../../../apps/apple/store-listing/) and [Play's](../../../apps/android/store-listing/) listings). Play takes 500 characters, the App Store 4,000. The release goes only to the stores in the file.

```json
{ "ios": { "en-US": "…", "pt-BR": "…" }, "android": { "en-US": "…", "pt-BR": "…" } }
```

## 4. Submit and hand over the click

```sh
gh workflow run apps-submit.yml --ref <tag> -f notes="$(cat <notes file>)"
```

Its `protect` job replaces a submission still waiting for approval, checks the notes, tags the builds `ios-<tag>` and `android-<tag>` so no API change can break them, and checks they can read the API at production and on `main`. If the check fails, submit a newer release. If GitHub refuses the tags, its error gives the commands to create them.

When the run waits, give the owner its link (`https://github.com/zoonk/zoonk/actions/runs/<run id>`), the version, what you tested on which devices, the English note, and the steps. For the iPhone app, the first is to open this version from TestFlight on an iPhone with the oldest iOS, signed in to an account with a goal, wait for Learn and play a lesson, and to tell you instead of approving if it closes. Then: open the link, **Review deployments**, tick `app-stores`, **Approve and deploy**. The run's summary has both builds and every note. After 30 days without an answer it expires.

Once approved, confirm each store's job passed. The stores are independent: `gh run rerun <run id> --failed` retries only the one that failed, asks for approval again and never submits twice. If the owner refuses, check that both tags are gone.

## An urgent fix

Publish a [hotfix release](../../../.github/DEPLOYMENTS.md#releases-and-hotfixes), build it, test the fix and one lesson in both builds, and submit as above. It takes the place of an older version still in review. For Android, that review ends as soon as the fix is uploaded, so ask the owner first, then build it with `gh workflow run apps-build.yml --ref <tag> -f replace-review=true`. Apple's faster review is a form in the owner's account ([request one](https://developer.apple.com/contact/app-store/?topic=expedite)): give them the text.

## When a store refuses a build

Read the store's message before changing anything.

- **The app is at fault:** fix it on `main`, publish a new release and submit that.
- **App Store, anything else** (a question, the listing, a missing answer): fix it in App Store Connect and submit the same tag again. It sends the same build.
- **Google Play, anything else:** fix it and send it again from the Play Console. Submitting the tag again does nothing, since production already holds that build.

## Raising `oldest`

`oldest` in [store-builds.json](../../../apps/store-builds.json) is the oldest version of each app Zoonk supports: a learner below it is asked to update. [The API's rules](../../../apps/api/AGENTS.md#apps-in-the-stores) say when it can go up and what else to set in that PR. Read the day a version became available to everyone from its store (`currentVersionReleaseDate` from `https://itunes.apple.com/lookup?bundleId=com.zoonk`, the update date on Play's page), never from Sentry, whose sessions include test builds.

## Setup

The accounts, keys, environments and store permissions both workflows need, and what expires, are in [setup](references/setup.md).
