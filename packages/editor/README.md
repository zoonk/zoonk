# Editor

The lesson editor: a lesson as learners read it, whole on one page, with every part open to change. It's for any Next.js app whose people write lessons; `apps/sites` mounts it for companies.

`@zoonk/core` owns every rule and reads whose lesson it is from the request. The package never imports an app, reads a host or an environment variable, or asks which app it's in (`scripts/verify/package-imports.test.mts`). What only one product has, such as its list of courses, its frame or its billing, stays in that product's app.

## Mounting it

An app that already shows `@zoonk/learn`'s screens (`LearnProvider`, the toaster, next-intl) adds:

- **The page:** `<LessonEditor actions canEdit coursePath lesson />` (`lesson/lesson-editor`), or `<BeingWritten />` (`lesson/being-written`) while our AI writes the lesson.
  - `lesson`: what core's `getBrandLesson` answers.
  - `canEdit`: whether this person may change it. Without it the page only reads.
  - `coursePath`: where the app shows the lesson's course. Each lesson is one step below it, by its id.
  - `actions`: seven Server Actions (`LessonEditorActions`), each a thin call to core's function of the same job: `publish`, `finish`, `undo`, `suggestLine`, `addPicture`, `createUpload` and `findSources`.
- **The words:** `editorMessages` in its messages, and this package in its list in `packages/i18n/src/build-catalogs.ts`.
- **The styles:** `@source` this package's `src` in its Tailwind sources.

`changes` holds what the editor publishes with, which an app's own forms can use too: `usePublish(actions)` puts an edit live and offers the way back, and `TheirChange` and `TextField` show what a colleague wrote meanwhile.

## How it works

One draft holds everything someone wrote (`draft-schema.ts`). This device keeps it, and Publish sends it whole to core's `publishLesson`, which merges it with what a colleague changed meanwhile. Both sides merge with the same functions of core (`mergeContent`, `mergeOrder`, `isAsSeen`), so the page shows what publishing does.

A kind of screen says which of its fields are lines, answers or rows in its layout (`screen-layout.ts`, `activity-layout.ts`, `practice-layout.ts`), so a new kind needs a layout and no new component.
