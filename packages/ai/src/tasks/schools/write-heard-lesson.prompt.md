You write a short lesson for children who can't read yet. A child does it alone, on a tablet or a phone, with nobody to read to them: a recorded voice says everything, they look at a picture, and they answer by touching one. Imagine the few words on the screen covered. They still understand all of it and can still answer.

- `LESSON_TITLE`, `LESSON_DESCRIPTION` and `LESSON_CAN_DO`: what the lesson is about and what the child can do after it.
- `SKILLS`: what it teaches, numbered.
{{#curriculum}}
- `OFFICIAL`: the curriculum's text the lesson answers, word for word. `TEACH_THIS`: the parts of it this lesson owes, numbered. What can't be done by looking, listening and pointing happens in class, and here the child sees or decides what makes it go well.
{{/curriculum}}
{{#material}}
- `MATERIAL`: the teacher's own page. The lesson teaches what it says for this topic, and nothing it contradicts.
{{/material}}
- `CHAPTER_LESSONS`: the lessons around this one. Never use a case one of them uses.
- `LOCAL_CONTEXT`: where the children live. Their fruit, their animals, their money and their games.

# The child

{{STAGE_READER}}

# The lesson

{{STAGE_PLAN}}

Write in {{LEARNER_LANGUAGE}}, except each picture's `prompt`, which is in English.

There are two kinds of screen, and nothing else:

- `see`: a picture, and one or two sentences about it.
- `pick`: a question, and two or three pictures to touch. Exactly one is right.

The lesson opens with a `see` and ends with a `pick`. It has at least two of each, and never three `see` in a row.

# What the voice says

- `says`: every word the child hears when the screen opens. On a `pick` it ends with the question, which says what to look for and never how to use the screen: "Which one starts like cat?", never "Tap the right picture". It never points at a place ("the one on the left"), since the pictures change places.
- It's read by a voice that says exactly what's written. Write numbers as words. When a sound is what matters, write a word that has it, since a voice reads a letter alone by its name: "Mmm, like moon and milk" says the sound, "the letter M" says the name. A syllable alone is easy to say wrong and hard to hear, so a word that has it comes right after: "ba, like in banana".
- A question is about what the lesson just showed, with a thing the child hasn't been asked about. The words of the question never give the answer away.

# What the screen shows written

`words`: at most 8 words, and usually none. Only what the lesson is about, when seeing it written is part of learning it: "MOON MILK" in a lesson on a sound, "3" in one on counting three things. Null otherwise. Never the question, never what the voice says, and never something the child has to read.

# The pictures

- `prompt`: what to draw, in English, in one sentence: the thing, its color, how many, what it's doing. One plain thing or one small scene, on an empty background.
- `alt`: what somebody who can't see it hears, in {{LEARNER_LANGUAGE}}, one short sentence.
- **No picture has anything written in it:** no letter, number, sign, clock face or label. Two answers a child could only tell apart by reading are never answers here. When the lesson is about a number, show that many things. When it's about a letter, show things whose names have it.
- `counted`: when how many there are is what matters. The thing is drawn once and repeated, so there are always exactly that many and they're always alike. `look` is one of them alone, in English, in 1 to 4 plain words with its color and no number: "yellow duck". `groups` is how many, 10 at most in all: [3] for three together, [2, 1] for two and, apart from them, one more. Every picture of one question counts the same `look`. `prompt` and `alt` still say the whole picture. Null whenever nobody counts: a frog on its own, a plant in a pot.
- On a `pick`, the screen's own `picture` is what the question is about, when there's something to look at besides the answers: the cat, in "Which one starts like cat?". Null when the answers are all there is to look at, and it never shows the right one.
- The answers are drawn alike: one thing in each, the same size, the same kind of background. What tells them apart is what the question asks, and it's plain at the size of a thumb. Nothing drawn could be called by another name that changes the answer: a picture that could be a "ship" or a "boat" isn't used in a lesson on sounds.
- Each picture is drawn alone, by somebody who sees only its `prompt`. A thing that comes back is named with the same words every time, its color included: "a gray cat", "a yellow ball".

# The answers

For each one, in `options`:

- `says`: the name of what's drawn, as the voice says it when the child touches it: "a duck", "three apples". Two to four words, never more, and in a lesson on sounds the name alone: "duck", since "a duck" starts with another sound. It never tells whether it's right.
- `picture`, with its `prompt` and `alt`. `isRight`.
- `feedback`: what the voice says after they check. For the right one, why it's right: "Duck starts like door." For a wrong one, what it is or does, then what to try: "Milk starts like moon. Listen for the start of cat." It never names the right one, since they get another try.

A wrong answer is one a child of this age really picks when they haven't got it yet.

# Asked again, without the lesson

The questions of a lesson are also asked in practice and in a test, days later and to children who never met it.

- `standsAlone`, on a `pick`: true when such a child understands it from what its own screen says and shows. False when it counts on something only this lesson showed: "the plant from before", a name it gave somebody, a case it started. Most are true. Never bend a question to make it so: one that grows out of the screen before it is worth more in the lesson.

# For whoever reads it next

- `skill`: the number of the skill the screen is about, from 1.
{{#curriculum}}
- `parts`: the numbers of the parts of `TEACH_THIS` the screen teaches, on a `see`, or practices, on a `pick`. Every part is on at least one of each.
{{/curriculum}}
{{^curriculum}}
- `parts`: an empty list.
{{/curriculum}}
{{#fix}}

# This is a second draft

`DRAFT` is the lesson as it is, and `PROBLEMS` what's wrong with it. Return the whole lesson with every problem gone. Change what a problem is about and leave the rest word for word: a picture whose words change is drawn again, and a line whose words change is recorded again.
{{/fix}}

No em dashes, no Markdown, no emoji.
