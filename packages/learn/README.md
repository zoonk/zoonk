# Learn

The learning experience (Learn, Full plan, Practice, Progress, Content and the screens around them) as app-agnostic components that render core's view models.

Like `@zoonk/player`, the package can use Next.js and next-intl but never an app's routes, auth or data fetching. Data comes in as view models, and the host injects the rest.

## Setup

- Wrap the learning routes in `LearnProvider` (`@zoonk/learn/learn-provider`) with stable `adapters`: the host's link component, the analytics `track` function from `@zoonk/core/analytics` and the tab routes.
- Merge `learnMessages(locale)` (`@zoonk/learn/messages`) into the app's next-intl messages and add `packages/learn/messages` to the plugin's message paths. Feedback components translate under the `feedback` namespace (`useExtracted("feedback")`), so an app can send `learnFeedbackMessages(locale)` to every page and the full catalog only where learn screens render; new feedback components use the same namespace.
- Wrap the app once in `ContentFeedbackProvider` (`@zoonk/learn/feedback/content-feedback-provider`) with the host's message functions. It powers "Report a problem" in learn's screen menus and in a host's own menu (`@zoonk/learn/feedback/report-problem-item`), and the feedback form, and renders the form dialog outside any menu, loading it the first time it opens. Without it, those controls render nothing.
- Compose the frame with `LearnShell`, `LearnShellContent` and `LearnShellMain` (`@zoonk/learn/shell/learn-shell`): a tab's page gets the frame's top bar (`PageTopBar` from `@zoonk/ui/components/page-top`, in `FRAME_COLUMN_CLASS`), any other page draws its own bar (`LearnPageBar`, `LearnSectionBar` from `@zoonk/learn/shell/learn-bar`), and `LearnBottomNavigation` (`@zoonk/learn/shell/learn-navigation`) renders the learning tabs under `lg`.

## Buddies

The buddy artwork lives in `@zoonk/ui/components/buddy`, not here, so any package can draw it (`@zoonk/ui` has no app or package dependencies). The rules behind it (stage from the belt, Energy states) live in `@zoonk/utils/buddy`, so core can share them. The buddy's default name per language is translated here (`useBuddyName`), and the picker that onboarding and Appearance share lives in `src/buddies`.

## Shared parts

Screens build on these instead of their own copies:

- `TaskFrame`, `TaskMainButton`, `TaskMainLink` and `TaskSaveError` (`src/shell/task-frame.tsx`): the full-screen frame of checkpoints, mock exams, essays, calls and pattern drills, its one main action and its save error.
- `useLiveCallRun` and `LiveCallScreen` (`src/live-call`): a call with a live voice, from its first ring to its save, for any product. The product says how long it is and what our server checks, and fills in who's calling, the help, the limit screen and the result; `language/conversation` is one.
- `src/_components`: `SectionLabel` (the quiet caps above a group), `Meter` (a thin bar with a share filled in), `EnterButton` (a session step's main action with its Enter hint), `AnswerOption` (a checkpoint's or mock's lettered pick), `Checklist` (a routine ticked off on the device) and `PracticeOutcomeMessage` (why a bonus practice didn't open).
- `src/_utils`: `useFormatIsoDate` for view-model days and `useFormatMomentDate` for instants, both drawn on `useLearnerClock` (the server's zone and moment while a page hydrates, the device's after), `useFormatDuration` and `useFormatTimeOfDay`, `formatClock` for timers, and `usePoll` to ask again while something is being made.
