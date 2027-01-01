# Editor

The lesson editor: a lesson as learners read it, whole on one page, with every part open to change. It's for any Next.js app whose people write lessons; `apps/sites` mounts it for companies.

`@zoonk/core` owns every rule and reads whose lesson it is from the request. The package never imports an app, reads a host or an environment variable, or asks which app it's in (`scripts/verify/package-imports.test.mts`). What only one product has, such as its list of courses, its frame or its billing, stays in that product's app.

## Mounting it

An app that already shows `@zoonk/learn`'s screens (`LearnProvider`, the toaster, next-intl) adds:

- **The page:** `<LessonEditor actions canEdit coursePath lesson />` (`lesson/lesson-editor`), or `<BeingWritten />` (`lesson/being-written`) while our AI writes the lesson.
  - `lesson`: what core's `getBrandLesson` answers.
  - `canEdit`: whether this person may change it. Without it the page only reads.
  - `coursePath`: where the app shows the lesson's course. Each lesson is one step below it, by its id.
  - `actions`: the Server Actions of `LessonEditorActions`, each a thin call to core's function of the same job.
- **The words:** `editorMessages` in its messages, and this package in its list in `packages/i18n/src/build-catalogs.ts`.
- **The styles:** `@source` this package's `src` in its Tailwind sources.

- **The way to try it:** `<TryLesson canEdit href lesson />` (`preview/try-lesson`) opens the lesson as learners play it, at a page of the app's own that draws `<LessonPreview check exitHref preview />` (`preview/lesson-preview`) with nothing around it.
  - `preview`: what core's `getLessonPreview` answers, only to someone on the team.
  - `check`: a Server Action over core's `checkPreviewAnswer`, which grades by code and saves nothing.
  - `exitHref`: where its ✕ and its end go back to, such as the lesson's editor.
  - `editHref`: the lesson's editor, when a person gets here without it. A pencil opens the screen in sight there.

`changes` holds what the editor publishes with, which an app's own forms can use too: `usePublish(actions)` puts an edit live and offers the way back, and `TheirChange` and `TextField` show what a colleague wrote meanwhile.

## How it works

One draft holds everything someone wrote (`draft-schema.ts`). This device keeps it, and Publish sends it whole to core's `publishLesson`, which merges it with what a colleague changed meanwhile. Both sides merge with the same functions of core (`mergeContent`, `mergeOrder`, `isAsSeen`), so the page shows what publishing does. The draft names a screen or a question by its `key`, which every version keeps; its `id` is the row it has now.

Trying a lesson uses the learners' player on the device (`@zoonk/player/preview/checked-adapters`), so there's no run, no model and no consent. A new thing the player asks its host for stays out of the preview until it has an answer there.

A kind of screen says which of its fields are lines, answers or rows in its layout (`screen-layout.ts`, `activity-layout.ts`, `practice-layout.ts`), so a new kind needs a layout and no new component.
