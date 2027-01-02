# Adding a country to Zoonk for Schools

A country, or a region with rules of its own, is one file in [places/files](../../packages/core/src/schools/places/files/), and its official curriculum is rows. Any country already works without one: it gets the usual starting points, and the school changes them. If yours needs a change in code, the place's shape is wrong: fix [the shape](../../packages/core/src/schools/places/place-schema.ts) for every country. [An invented country](../../packages/core/src/schools/places/invented-country.unit.test.ts) with every odd rule at once keeps that true.

## The place

1. **Copy the closest file** and set `code` (ISO 3166, `MX` or `US-TX`) and `parent` (`default`, or the country of a region). Fill only what differs from the parent. `holidays`, `exams` and `words` add to the parent's; any other field replaces it whole.
2. **Read the law itself** for each rule and give it a `source`: the link, the article and the day you read it. A value without one is a starting point the school changes. Leave out a rule you can't find: empty means the school decides. A summary, a blog or a model's memory is never a source.
3. **A rule with a source is a floor.** A school can ask for more attendance, more days or a higher pass mark, never less, and `openYear` refuses the rest. `ai` is a ceiling, read from today's file on every use and never copied into a year. Read what its law limits: one on AI that writes leaves listening to a student speak to `listens`.
4. **`privacy` waits for the country's privacy law.** Until someone reads it and fills it, a school there keeps no student records.
5. **`words` are whole labels, as they stand alone on a screen,** in each language the place needs. Never put one inside a sentence: "Close the {term}" is wrong in every language with genders. A phrase that needs the noun is a word of its own (`closeTerm`). Names of terms are whole too, with `{n}` for the number.
6. **`absenceNotice` is only for a law that makes the school tell an authority** about a student who missed too much. Without it, no screen offers the letter.
7. **`diary` is what a printed class diary has here beyond what everyone's has:** how somebody who was there is written, who signs, and the sentence a law has them sign (`certifies`).
8. **`exams` are the official ones its students sit,** by grade, and a teacher drafts a test shaped like each. One learners prepare for on Zoonk only needs its names and which part each subject is: its numbers and questions come from its notice. For any other, write its questions, choices and minutes from the official document, and load its own list (`isExam`) with the curriculum's codes each of its codes asks about, tied by reading both texts and never from a publisher's table. Leave out an exam that's mostly answered in writing, such as a GCSE, or in ways paper can't take, such as many US state tests: ours would only look like it.
9. **`earlyWriting` names the subject children learn to write in.** Give `lists` only for stages teachers there use, each sample taken from the published source it cites, never made up.
10. **List the file** in [index.ts](../../packages/core/src/schools/places/files/index.ts).

## The curriculum

1. **Read its license before its text.** `textUse` is `show` only when the license allows a paid product to show it. With no license found, it's `own-words`: our short title, the code and a link.
2. **Find the publisher's data file** and read it with a reader in [curricula/sources](../../packages/core/src/schools/curricula/sources/). A CASE file and a spreadsheet need no new one. A new reader maps the publisher's grades and subjects to the place's keys, and throws on a name it doesn't know.
3. **Name it in the place's `curricula`,** by subject, grade and dates when they differ.
4. **Load it** with `pnpm zoonk staff load-curricula`, which writes it for every school. A new source joins `readSource` in [official-curricula.ts](../../packages/core/src/schools/curricula/official-curricula.ts). Running it again changes nothing, and a new release keeps the rows classes point at. A school whose place names no curriculum follows its place's loaded ones from its first year. Give each topic a short name and a picture in the names file beside its reader ([topic-names.ts](../../packages/core/src/schools/curricula/sources/topic-names.ts)): `curricula:names` counts what has none.
5. **Credit it** in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) when its data is in the repository. A file as large as the US one stays out.

## Before it goes live

- One pretend student for each way to pass and to fail, and one who arrives in the middle, worked out by hand from the law and added to [official-rules.unit.test.ts](../../packages/core/src/schools/places/official-rules.unit.test.ts) with the article beside each.
- The year's days, hours or sessions match a count made without our code.
- The number of items matches the official document, and 50 picked at random match it word for word.
- Twenty codes or phrases typed the way teachers there write them find the right item first.
- The longest grade and term names fit a phone, and so do a grade with comments only and the longest list of attendance codes.
- A yearly look is scheduled before the school year starts, and one for each change already announced.
