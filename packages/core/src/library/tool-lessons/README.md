# Lessons on a tool

A lesson whose skill is done on a real tool (a program, a query, an instrument, a message, a pencil), and any lesson whose drawing didn't come out. It has the format of [a drawn lesson](../drawings/README.md) and the feel [zoonk-design](../../../../../.agents/skills/zoonk-design/references/drawn-lesson.md#on-a-tool) describes: what it is, what it's for, what to know first, seen done, their turn, a question somewhere new, the map.

## How one is made

`apps/api/src/workflows/lessons/write-tool-lesson.ts`, one model call per step, from the brief the lesson already has:

1. **The lesson** (`write-tool-lesson`): every screen in one call, on the tool the brief picked (`listLessonTools`). Its prompt shares its parts with the drawn lesson's (`drawn-lesson/parts/`): change a rule both follow there. When no tool has them do the skill, `tool` is null and questions take its place.
2. **What code finds** (`build-tool-lesson.ts`): each try goes through the activity's own validator, and every program, query and sound in the lesson really runs. A query's rows are worked out by running it, never written. What's broken or weak goes back, twice at most, and only an answer with fewer problems is kept.
3. **A last read** (`read-tool-lesson`) by somebody who knows the subject, as a drawn lesson has.

A try or an example that still doesn't work is left out when the rest teaches without it (`dropBrokenScreens`). When nothing's left to do on the tool, the same brief is written once more with questions.

## The screens

They're ordinary steps, with no row of their own beside them, so staff fix them [as any lesson](../../../../../.agents/skills/zoonk-staff-data/references/fix-a-lesson.md).

- The opening and the uses are the drawn lesson's `pictures` and `uses`. With no drawing to keep their icons, the lesson carries them in `icons`, looked up by name on each read (`loadScreenIcons`), so a library icon never changes its name.
- **An example on a tool that does something by itself** (`isShownTool`: a program, a query, a chord, a tune, a rhythm) is an `explanation` with the tool in `explore` and `drawn.kind` `tool`: the learner presses, it happens, and only then does the bar say why. A rhythm sits in `drawn.rhythm`, since the store's older apps fail on one in `explore`.
- **A try** is an `activity` with `practice`. The lesson showed the tool already, so it opens on the work. A tune or a rhythm is new each time, so it's heard first.
- `categorize` isn't offered: its board is checked whole and its misses count, and nothing in a try does.
