# Editor

Two lesson editors for any Next.js app whose people write lessons; `apps/sites` mounts both for companies.

- **`lesson`:** a lesson as learners read it, whole on one page, with every part open to change. A company's team-only and job lessons use it.
- **`page-lesson`:** a lesson of a company's page, made of real pictures of its product or its own code, one screen at a time ([below](#a-lesson-made-of-pictures)).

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

## A lesson made of pictures

An app mounts it with `<PageLessonEditor actions lesson onPublished onTry takeFiles />` (`page-lesson/page-lesson-editor`) and plays the draft with `<DraftPlayer draft exitHref id pictures />` (`preview/draft-player`).

- `lesson`: what core's `getLessonDraft` answers, with how many visitors got to each screen.
- `actions`: `PageLessonActions`, thin calls to core's functions of the same jobs (`brands/lesson-drafts`).
- `onTry`: goes to the app's page for the player. Everything written is saved by then.
- `takeFiles`: the pictures someone picked before the lesson had an address.

**A screen of code is typed where readers will see it** (`code-screen`). Code pasted in fences, as docs write it, or copied from a terminal comes as its files and commands (`readPastedCode`), and a marked line keeps its mark as lines come and go over it (`moveMarks`).

**The server keeps the draft**, saved as someone writes, so they go on from their phone to their laptop and two people can write at once. `useSavedDraft` sends what this device wrote over what it last had, and core joins it with a colleague's (`mergeDraft`). Until the server answers, the device has it too.

**The cover asks nobody anything it can tell.** A photo that comes first is the cover by itself (`usePhotoCover`), told from a screenshot by its pixels (`isPhoto`). For a screenshot, someone picks one of the thin `COVER_ICONS`.

**Pictures never wait for the network.** `usePictures` shows a picture from the device and sends it behind. A video is cut on the device (`cutClip`), so only the seconds someone picked leave it, without sound. A press on a screenshot rings the control under it (`fitRing`), read from its pixels.

What's wrong with a draft is one list, `findDraftProblems` in core: the editor shows each where it is and the server refuses to publish on the same ones, so a new rule goes there. It never stops someone from writing.
