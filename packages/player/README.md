# Player

The lesson player for Library lessons. Apps render `LessonPlayerProvider` (`@zoonk/player/lesson/lesson-player-provider`) around `LessonPlayerShell` (`@zoonk/player/lesson/lesson-player-shell`), and load the package's translations with `playerMessages` (`@zoonk/player/messages`). How its screens look and what stays in place is in zoonk-design's [study loop](../../.agents/skills/zoonk-design/references/study-loop.md). Links, images, the API client and analytics are injected by the app, and slots let it replace parts such as the completion moment or add "Report a problem" to the menu; grading, runs and completion live in `@zoonk/core/lesson-player`.

## Layout

- `src/lesson`: the player itself. One reducer (`lesson-player-reducer.ts`) drives every step kind. Every screen the learner leaves stays mounted but hidden while the lesson can still show it, so coming back shows it as they left it. A picture still being drawn is waited on through the `getLessonPictures` adapter, and a numbered picture's numbers are drawn into it. Charts and timelines come from `@zoonk/learn/visuals/lesson-visual`, and tables from the screen's Markdown.
- `src/lesson/embed`: a company's lesson as part of someone else's page. The window is the frame, so its CSS lays the same screens out by the window's size, with no header, gutter or key hints.
- `src/drawings`: a lesson's drawing, for a lesson that teaches on one (`lesson.drawing`). Its colors go to the page as `light-dark()`, so no code reads the theme.
- `src/lesson/drawn`: the screens with `content.drawn`, on that drawing. A watch and a try hold Next until they were played or came out right (`_utils/drawn-steps.ts`), show their result in the bar themselves, and never count in the score. The board counts each first tap, gives each situation a segment of its own and never comes back.
- `src/activities`: interactive activity renderers, one folder per template (see `src/activities/README.md`).
- `src/components`: the language exercise components (`exercise-step.tsx` plays alphabet, vocabulary, fill-blank, match-columns, multiple choice, reading, listening and translation screens through them) and the scene primitives they share.
- `src/questions`: the tutor, always the learner's buddy by face and name (`@zoonk/learn/conversation/tutor-identity`; a neutral "Buddy" before they pick one): its sheet, streaming, conversation recovery and Markdown, for a lesson in the player (with "Explain it more simply" and "Explain in more detail" as one-tap questions) and, through `AskTutor` (`@zoonk/player/questions/ask-tutor`), for a chapter, plan or finished mock on their screens. Apps import `@zoonk/player/questions/styles.css` in their stylesheet entry point, and pages that place `AskTutor` send the player's messages. Authorization, allowances, shared answers, persistence and generation stay in Core and the API.

## Styling

Shared scene primitives (`player-read-scene`, `player-choice-scene`, `step-layouts`) own layout, spacing and baseline typography; step components adapt data into them. When a screen needs a variation of a shared pattern, add a semantic variant to the primitive instead of one-off styling. Local styling fits content unique to one feature, such as vocabulary word display or grammar highlighting.

Anything the learner presses or drags (answer options, word chips, cards, slots, handles) and every chart or drawing with labels is `select-none`, so on a touch screen a held finger presses or lifts it instead of selecting its words. Text the learner reads stays selectable, including words and passages in it they tap (to see a meaning or mark a passage), so a copied sentence keeps them. The browser tests' accessibility scan fails on any it finds (`@zoonk/testing/accessibility/text-selection`).
