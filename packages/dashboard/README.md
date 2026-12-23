# Dashboard

The screens where a team runs its courses, for any Next.js app with a team behind it. `apps/sites` mounts them for companies.

Like `@zoonk/learner-web`, the package brings its route views, Server Actions and words. `@zoonk/core` owns every rule and reads whose team it is from the request, so nothing here takes an acting person or a team from the browser. It never imports an app, reads a host or an environment variable, or asks which app it's in (`scripts/verify/package-imports.test.mts`).

## Mounting it

An app that already serves `learner-web`'s screens adds:

- **Its route files**, one line each (`export { CoursePage as default } from "@zoonk/dashboard/courses/course-page"`):

  | Route                                      | Export                                                                 |
  | ------------------------------------------ | ---------------------------------------------------------------------- |
  | `/dashboard/courses`                       | `Courses` and `NewCourseAction` (`courses/courses`), in the app's page |
  | `/dashboard/courses/new`                   | `NewCoursePage` (`courses/new-course-page`)                            |
  | `/dashboard/courses/[courseId]`            | `CoursePage` (`courses/course-page`)                                   |
  | `/dashboard/courses/[courseId]/[lessonId]` | `LessonPage` (`lesson-editor/lesson-page`)                             |
  | `/api/dashboard/courses/[courseId]`        | `GET` (`courses/export-course-route`)                                  |

- **A frame** around `/dashboard`: its layout turns away whoever isn't on the team, and its `not-found.tsx` draws a record the team doesn't have.
- **The words:** `dashboardMessages` in its messages, and this package in its list in `packages/i18n/src/build-catalogs.ts`.
- **The styles:** `@source` this package's `src` in its Tailwind sources.

The screens link to `/dashboard/courses/new/your-ai`, `/dashboard/problems/[id]`, `/dashboard/changes/[id]`, `/dashboard/settings/billing`, `/learn/[id]` and `/today`.

## Where things are

- `lesson-editor`: a lesson as learners read it, every part open to change. One draft holds everything someone wrote (`draft-schema.ts`), this device keeps it, and Publish sends it whole to core's `publishLesson`, which merges it with what a colleague changed meanwhile. A kind of screen says which of its fields are lines, answers or rows in its layout (`screen-layout.ts`, `activity-layout.ts`, `practice-layout.ts`), so a new kind needs a layout and no new component.
- `courses`: the list, a course, and the ways to add to it.
- `changes`: putting an edit live, undoing it, and what changed before.
- `documents`: what the course box reads.
- `page`: pieces every page shares.
