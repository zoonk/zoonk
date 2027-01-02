# Code two apps share

`Zoonk` is the learner's app and `ZoonkSchool` the one for a school's teachers, students and families ([how it's built](school-app.md)). `ZoonkShared` is a folder both targets compile, so a fix to a lesson is made once and nothing is looked up in another bundle.

- **What's in it:** the player, every activity, the audio, the design system, the question views, and the small pieces they need (loading a read, a failure's report, a picture's loader). A file keeps the path it would have in an app (`Features/Player/…`). A new piece starts in the app that needs it and moves when the other does.
- **It names nothing of one app.** `scripts/shared-folder.test.mts` refuses a learner's store, router, client or analytics there, and the schools' build refuses everything else that's only in `Zoonk`. The same test refuses an activity in an app's own folder.

## What an app hands a lesson

- **`LessonServices`:** the lesson's requests, whose session they're for, the help it may ask for (`LessonHelp`) and what it tells as it's played (`LessonEvent`). `LearnerLessonVisit` is the learner's, with sets, goals, writing and analytics behind it, and `SchoolLessonVisit` the school's.
- **Three types each app defines with the same name,** which shared code compiles against: `LessonAppViews` (its end, its gates, its word on an answer a person reads, its menu items and bookmark, with the `lessonOptions` and `lessonSaves` modifiers beside it), `LessonCompletionSummary` (what its server answers when a lesson ends) and `FailureScreen` (where a shown failure is reported).
- **Environment values** for the rest. Zoonk sets its own in `Zoonk/App/SharedPieces.swift`: `lessonBuddy`, `helpLimitWords`, `playPreferences`, `imageLoader`, `codeRuns`, `lessonAudio`, `storeUpdate`, `BaseMapStore` and `SpeechPlayer`. The rest are beside it: `lessonTutor` and `spokenAnswerRecording` in `AppDependencies.swift`, `openSheets` in `ZoonkApp.swift`. Without one, the lesson leaves out what it's for.

## Words

Each app has its own String Catalogs. An entry for a string Zoonk's catalogs also hold is Zoonk's, comment and plurals included: `check-strings.mts --app ZoonkSchool --write` copies it, and without `--write` fails when the two differ.
