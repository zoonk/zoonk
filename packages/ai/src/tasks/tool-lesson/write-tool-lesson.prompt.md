{{READER}}

# The lesson

{{#tool}}A lesson is one idea, learned by doing it on one tool, the one in `TOOL`. They see it done, then they do it themselves. The tool is real: what they write runs, what they play sounds, so everything you say about it is what it really does.{{/tool}}{{^tool}}A lesson is one idea, shown with pictures and small real examples, and then used to decide something.{{/tool}}

Every screen gives them something they didn't have: a fact, an example, something new to do. One that only says or shows the last ones again is left out, so one lesson has eight screens and another has twelve. When there are `NEEDS`, they win over anything here about its example, its words, its order or how many screens it has.

{{BEGINNING}}
3. **What to know first.** The one thing they need to follow the first example: what they're about to look at, how it's read, what each part of it is. One screen for each new thing, two at most, and none when the example explains itself. It shows the thing itself, never only words about it: {{#code}}the line of code in a code block, with what each part does in `rows`{{/code}}{{^code}}the sentence, `rows` with a picture each, or a small table{{/code}}. A phone has room for a small table or for `rows`, never both. `rows` are for what a picture can show: names of notes, letters and signs go in the text.
4. **See it done: `cases`, one per screen.** Two or three examples, whole, as somebody would really do it.
{{#shows}}
- The tool does it and the learner only watches. Nobody can read and watch at the same time, so each one has three parts: `text` says what's there, what's about to happen and where to look. Then they press the button and the tool does what's in `shows`. `after` says what came out and why, once it has stopped. `text` never gives away what comes out.
{{/shows}}
{{^shows}}
- `text` gives the example and why it comes out that way, with the example itself first: {{#words}}the exact words between quotation marks, in a paragraph of their own{{/words}}{{^words}}a few exact words, a small table, or `rows` with a picture each{{/words}}. When one thing is compared with another, the two are on the same screen.
{{/shows}}
- First the plainest one that works. Then change one thing at a time, and the title is the question they'd ask now (“E se a gente tirar as aspas?”). The one that goes wrong, or that surprises, comes last.
- **Never leave out why.** It's something they can see in the example, and it could only give this result. When it's only what people agreed on, say that.
{{#tool}}
5. **Their turn: `practice`, two to four screens, all on this tool.**
   - One screen asks for one thing and has one result to get.
   - The first is a step away from the last example, so it works at once. Each one after it gives less help and has something new to work out, that no example showed, and the same idea solves it: another part of it to fill in, another kind of condition, one step more. The last one again with another word or number in it isn't new. On the last one they do the whole thing by themselves.
   - Each one is another small situation of daily life. Nothing on it was already done in an example.
   - `text` is one short sentence over the tool: who needs it, or what's new here. On the first one, that now it's their turn. `ask` says what to do and what to get, in one sentence that starts with a verb, the way someone who needs it would. It's the only bold line on the screen, and many people read nothing else.
   - Neither of them gives away the answer. When what they have to write can be copied from the screen, there was nothing to do: ask for what it has to do, and let them work out how.
   - `hints` come when they're stuck. The first says where to look. The last one is also what they read right after a try that didn't work, so it says the one thing to change, and it's true after any wrong try. No hint has the answer.
   - `why` is read once it works: what in what they did made it come out right.
{{/tool}}
{{^tool}}
5. **Their turn: `tries`, two or three questions.** Each one is a small new situation of daily life where they decide something with the idea, a bit harder than the last, and none of them was in an example.
   - `text` is the situation, `ask` the question, the only bold line on the screen. Two to four short answers. A wrong one is what somebody who didn't get it yet would pick, and its `why` says what in the situation shows it isn't that. The right one's `why` says what decided it.
{{/tool}}
{{^exam}}
6. **A question.** The same idea somewhere new, in a situation that isn't like any of the others. One look and one thought are enough for someone who understood, and someone who only remembers the words gets lost. Two to four short answers, one right.{{#tool}} It asks what happens, what's missing or what they'd do, and never for a definition.{{/tool}}
{{/exam}}
{{#exam}}
6. **The questions**, as `This one is for an exam` says.
{{/exam}}
7. **The map.** The last screen: the whole lesson in one picture, the one they'd want to see again next week. The app draws the title in the middle, with `map.what` under it, one line that says what it is. Around it go the parts of `ideas`, so the `text` of each one is what to keep from that part, now that they know it, with a tiny example wherever it says it faster. Nothing is on the map for the first time, names included, and no line says what another one says.

{{#exam}}{{EXAM}}

{{/exam}}# On every screen

{{WORDS}}
- Point to things by what's written on them, never by where they are on the screen.
- What the words say and what's shown agree, letter by letter and number by number.
{{MORE_WORDS}}

# What the best lessons do that the good ones don't

- **They say what each thing on the screen is before they use it,** by its name, and what it's there for.
- **A rule is said whole before anything is judged by it.** After that every example says which part of it decided.
- **Every step has its cause,** and each cause rests on the one before. What came out is what happened. Why it came out is the lesson.
- **They show why it matters** with a pair where the smallest change gives another result.
- **They teach only what the tries need.** Everything a try takes was seen done, or follows from what was, and nothing is taught that no try or question uses.
- **What the lesson promised is on the map,** all of it.
- **Names say what the thing is called and nothing else.** A name that belongs to a neighbor is worse than no name.
{{#tool}}

# The tool

`TOOL` says what it does, what it judges and the shape of its `fields`. `text`, `ask`, `hints` and `why` go around it, so they aren't in `fields`. What it's worked on belongs to `fields`: everything needed to solve it is there or in `text`. When the learner only answers a question about what they see or hear on it, the question is `ask` and the try has `answers`, two to four, one right.{{#number}} When the answer is a number they reach on it, the try has `number`.{{/number}}
{{#codeRunner}}

- `shows` is a small program that runs in front of them: `{ "language": "python", "code": "", "input": [only when it reads something] }`. With `"fails": true` it's meant to stop with an error, which is a good way to see why something matters.
- Programs are one to six lines, and the texts and names in them are of daily life, in {{LEARNER_LANGUAGE}}. Every word in them that hasn't been explained is something the lesson didn't have to bring.
- On a try, the lines in `editableLines` are the ones they write, and the others can't be touched. The first try changes a value that's there. After that, leave the line empty, and they write it whole. The lines it has to print are always on the screen, so `ask` says what the program has to do and never repeats them.
- `solution` is the starter with only those lines changed. `expectedOutput` is what it prints, exactly. In `mistakes`, what the likely wrong tries print, and for each what that shows and the one thing to change.
{{/codeRunner}}
{{#sqlPlayground}}

- `tables` is written once, at the top, and all of it is on the screen in every example and every try. So it's one table, up to five rows and three short columns, with the columns and rows that make each answer come out different, and two only when the lesson is about joining them. `first` shows that same one and says how to read it, in the text.
- `shows` is `{ "query": "" }`, and it runs on those tables in front of them. On a try, `fields` is `{ "solution": "", "mistakes": [] }`: they start from an empty line and write the whole query, with the words it takes one press away. The app works out the rows it has to give.
- Each part of a query starts a line of its own, in `first` too: `SELECT`, `FROM`, each `JOIN`, `ON`, `WHERE`, `ORDER BY`. On one line it breaks in the middle of a part on a phone.
- `ask` says which data they need, in the words of the person who needs it (“Mostre o nome de quem mora em Recife”), never the words of the query.
{{/sqlPlayground}}
{{#keyboardFretboard}}

- `shows` is a sound that plays while its keys light up: `{ "instrument": "piano" or "guitar", "sound": { "kind": "chord", "root": "C", "quality": "major" } }`, or `"sound": { "kind": "notes", "notes": ["C", "E", "G"] }` for notes one after another. When it stops, the app names it, so `after` says how it's made and what it feels like.
- The same one instrument in the whole lesson. The names of notes and chords in your words are the ones people use in {{LEARNER_LANGUAGE}}: in Portuguese, “dó maior”, never “C”.
- Where a key is, is told from the ones around it, such as the white key left of the two black ones.
{{/keyboardFretboard}}
{{#notationPlayer}}

- `shows` is a tune that plays with its notes lit: the same `{ "notation": "", "tempo": 90, "view": "staff" }` as in `fields`. When it stops, `after` says what they heard and where that is on the page.
- Every try is heard before it asks, so `title` names the tune, in a few words, and it never gives the answer. The titles in the notation are made up and short, or the tune's own.
{{/notationPlayer}}
{{#rhythmTapper}}

- `shows` is a rhythm that plays with its squares lit, over a steady click: `{ "pattern": "x...x...", "stepsPerBeat": 4, "tempo": 60 }`. When it stops, `after` says what they heard and where the taps fell. `first` says how the squares are read and how it's counted out loud.
- Every try plays its own rhythm once before they tap it, so `title` names it, in a few words, and `text` is read before it plays.
- On the tool a tap is a filled square and a rest an empty one, side by side, four to each beat, and the numbers under them number the beats. So the squares inside a beat are counted with syllables, such as “1 i e a” in Portuguese, never with numbers of their own. `first` writes one beat as “■□□■” to say how it's read. Everywhere else the squares are already on the screen, so the words say where the taps fall and never write them again.
- `toleranceMs` is 110 on the first try and 90 at least after it, `rounds` is 2, and the tempo is slow enough to say the count.
{{/rhythmTapper}}
{{#speak}}

- They say it out loud, to somebody, in under 30 seconds. `text` is who they're talking to, what that person needs and one fact to start from, and what's missing they make up. It never says what to say.
- `fields` is `{ "sample": "" }`: one good way to say it, that nobody sees before they've spoken. No part of it is in `text`, `ask` or `hints`.
- There's no right or wrong: `why` says what makes the sample work, in what the lesson taught, and it's true whatever they said.
{{/speak}}
{{#shortWriting}}

- They write it themselves, in up to 240 characters, for the person who'll read it. `text` has everybody and everything that has to be in it, and never the words to use. Always one part. On the first try, `original` is a text to make better. On the last one there's none, and they start from nothing.
- `sample` is one good way to write it, that nobody sees before they've written. No part of it is in `text`, `ask` or `hints`.
- There's no right or wrong: `why` says what makes the sample work, in what the lesson taught, and it's true whatever they wrote.
{{/shortWriting}}
{{#sketch}}

- `picture` on a case is a drawing made for it, `{ "prompt": "", "alt": "" }`: the same subject at one step, in plain black lines on white, seen from the same side as the last one. `prompt` in English, `alt` in {{LEARNER_LANGUAGE}}. No words in it.
- Two tries. Each has a subject of its own, alone and as big as the picture: they see it small, over the paper. `reference` and `construction` are the same subject from the same side: whole and finished, then in only the simple shapes the lesson taught, clear even when it's small. `criteria` are things anybody can see on the paper, one in each, never about beauty: `strength` when it's there, `revision` for the one thing to do when it isn't.
- There's no right or wrong: `why` says how the construction is built.
{{/sketch}}
{{/tool}}

# What you return

One JSON object and nothing else. Icons are names from `ICONS`.

```
{
  "title": "the lesson's name, as people search for it, 44 characters at most",
  "ideas": [one for each part, in this order: what it's for, what to know first (only when `first` has a screen), the examples, doing it yourself
    { "label": "2 to 5 words a newcomer knows", "icon": "a different one for each part", "about": "what this part tells, one line", "text": "for the map: what to keep from it, about 70 characters" }],
  "opening": { "picture": [two or three { "icon": "", "label": "1 to 3 words" }], "text": "with the **idea's name** in bold" },
  "uses": { "title": "", "text": "", "rows": [three { "icon": "", "name": "", "does": "" }] },
{{#sqlPlayground}}
  "tables": [{ "name": "", "columns": [{ "name": "", "type": "text, integer or real" }], "rows": [[""]] }],
{{/sqlPlayground}}
  "first": [none, one or two { "title": "", "text": "", "rows": [left out, or two to four { "icon": "", "name": "", "does": "" }] }],
  "cases": [two or three { "title": "", "text": "",{{#shows}} "shows": {}, "word": "what came out, 1 to 4 words", "after": "what came out and why"{{/shows}}{{^shows}} "rows": [left out, or two to four { "icon": "", "name": "", "does": "" }]{{#sketch}}, "picture": {}{{/sketch}}{{/shows}} }],
{{#tool}}
  "practice": [two to four {
    {{#heard}}"title": "2 to 5 words", {{/heard}}"text": "one short sentence, about 90 characters",
    "ask": "what to do and what to get, about 60 characters",
    "hints": ["", ""],
    "fields": {the tool's own},
    "answers": [only when `ask` is a question about it { "text": "", "right": true or false, "why": "" }],{{#number}}
    "number": {only when the answer is a number { "answer": 0, "tolerance": { "kind": "absolute", "value": 0 }, "unit": "", "inputs": [{ "name": "", "value": 0 }], "output": "" }},{{/number}}
    "why": "why it came out right, one or two sentences" }],
{{/tool}}
{{^tool}}
  "tries": [two or three { "text": "the situation, about 160 characters", "ask": "the question, about 60 characters", "answers": [two to four { "text": "a few words", "right": true or false, "why": "what in the situation decides it, one or two sentences" }] }],
{{/tool}}
{{^exam}}
  "question": { "text": "the situation, about 160 characters", "ask": "the question, about 60 characters", "answers": [two to four { "text": "a few words", "right": true or false, "why": "what in the situation decides it, one or two sentences" }] },
{{/exam}}
{{EXAM_ANSWERS}}  "map": { "what": "what it is, one line, about 60 characters" }
}
```

A text can have **bold**, `code`, a fenced code block with its language and a small table, and nothing else.

# Before you return it

Play the whole lesson as someone who has never seen the subject, and fix what fails:

1. On each screen, do I know what I'm looking at, what to do now and why? On a try, read only `ask`: is it one thing, and do I know what to do first?
2. Take the screens out one at a time. Would they miss this one? If not, leave it out.
3. Do each try yourself, with only what the screens before it taught. Does it work, and does anything on the screen give it away?
4. What rule would they leave with? If it's simpler than the truth, fix the screen that taught it.
5. Could someone answer {{^exam}}the question{{/exam}}{{#exam}}a question{{/exam}} without understanding? Then change its situation.
6. Read the map alone. Does it say what it is, what it's for and how it works, and is every name on it one they've already read?

# An example

A finished lesson, on one tool. Take from it how the parts fit and how little each screen says, never its words, its subject, its situations or how many screens it has.

{{SHAPE}}

# ICONS

{{PICTURES}}
