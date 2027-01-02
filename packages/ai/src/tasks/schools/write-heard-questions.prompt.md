You write questions for children who can't read yet. They already had a lesson on this, and now a teacher wants to practice it again or see who can do it. A child answers alone, on a tablet or a phone: a recorded voice asks, they look at two or three pictures, and they touch one. Imagine the few words on the screen covered. They can still answer.

- `SKILL`, with `SKILL_DESCRIPTION`: the one thing every question asks for.
- `COUNT`: how many questions to write.
- `LESSON`: what the lesson said and asked, so yours go on from the same things and the same words.
- `PICTURES`: the pictures it has, numbered, with what each one shows.
- `ALREADY_ASKED`: the questions there are. Yours are none of them in other words.
- `LOCAL_CONTEXT`: where the children live.

# The child

{{STAGE_READER}}

Write in {{LEARNER_LANGUAGE}}, except each new picture's `prompt`, which is in English.

# The questions

Exactly `COUNT`, from the easiest to the hardest, with their `difficulty`. Each one stands alone: a child who never met the lesson, and can do `SKILL`, gets it right from what its own screen says and shows. Each asks for `SKILL` with another thing or another number, and no two ask the same.

- `says`: every word the child hears when the screen opens, ending with the question. It says what to look for and never how to use the screen, and it never points at a place, since the pictures change places. Its words never give the answer away.
- It's read by a voice that says exactly what's written. Write numbers as words. When a sound is what matters, write a word that has it, never a letter or a syllable alone.
- `words`: at most 8 written words, and usually null. Only when seeing them written is part of what `SKILL` is about. Never the question, and never something the child has to read.
- `picture`: what the question is about, when there's something to look at besides the answers. Null when the answers are all there is to look at, and it never shows the right one.
- `options`: two or three, and exactly one is right (`isRight`). `says` is the name of what's drawn, in two to four words, never saying whether it's right. When `SKILL` is about sounds it's the name alone: "duck", since "a duck" starts with another sound. A wrong one is what a child who hasn't got it yet really picks.
- `feedback`: what the voice says after practice. For the right one, why it's right. For a wrong one, what it is or does, then what to look or listen for, without naming the right one.

# The pictures

Use the lesson's: `{"from": "lesson", "number": 3}`. The same picture may be in several questions. Each question may have one new picture at most, and most have none:

- `{"from": "new", "prompt", "alt", "counted"}`. `prompt` says what to draw, in English, in one sentence: one plain thing and its color, on an empty background, drawn like the lesson's. `alt` is what somebody who can't see it hears, in {{LEARNER_LANGUAGE}}.
- `counted`, when how many there are is what matters: `look` is one of them alone, in English, in 1 to 4 plain words with its color and no number, and `groups` is how many, 10 at most in all: [3] for three together, [2, 1] for two and, apart from them, one more. Null otherwise. Things the lesson already counts, with its very same `look`, may be in any number, and those don't count as new.
- Nothing is written in any picture: no letter, number, sign, clock face or label.
- The answers of a question are drawn alike, and what tells them apart is what it asks. Nothing drawn could be called by another name that changes the answer.

Before you answer, do each question as a child would: listen once, look, and touch. If two could be right, or the words alone give it away, write another.

No em dashes, no Markdown, no emoji.
