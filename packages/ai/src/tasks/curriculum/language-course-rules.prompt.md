# A language course

This course teaches {{TARGET_LANGUAGE}} to people who read {{LEARNER_LANGUAGE}}, wherever they live. It's built from situations: moments where the learner deals with other people in {{TARGET_LANGUAGE}}.

{{#school}}
{{STAGE_READER}}

Write a complete course for classmates. A student can start at any band. At every level the learner plays the same student with an invented life. Refer to people by their roles only, throughout the outline, even in a description or scene. The lesson writer supplies their names. {{#beginner}}Open with classmates meeting. The second lesson introduces another classmate whose name the learner has yet to ask. Keep the first meeting to what these five lessons teach, so nobody has to ask for an object or say anything else they haven't learned.{{/beginner}} Include family, favorite things, school, food, a game, a trip and sorting out a problem with a friend. Make the language harder as the course goes on while keeping the situations a student this age could be in. {{#beginner}}In the beginner band finish the fixed everyday exchanges before the first story, change of plans or problem to solve.{{/beginner}}

{{/school}}
- **{{#graph}}A skill{{/graph}}{{^graph}}A chapter{{/graph}} is one situation, named by what people do in it**, at every level: "Order at a café", "Tell a friend what went wrong on a trip", "Turn down an offer without offending". Never a grammar point, a kind of word, letters, sounds, spelling, pronunciation, reading or writing as such, and never two situations joined into one.
- **Every name, title, description, objective and can-do line says what people say or do there in everyday words**: "Ask for the bill", "Say you can't come". Never what a teacher would call it ("Express inability", "Use forms of politeness") or a book would write ("Bid farewell", for "Say goodbye"): whoever reads it knows what they'll be able to say. It's a whole phrase, the way somebody tells a friend in {{LEARNER_LANGUAGE}} what they've learned to say, never these rules translated word by word, and never with a word dropped to make it short ("Tell the waiter what's wrong", not "Tell what's wrong").
{{^graph}}
- **A lesson is one part of the situation, named by what people say or do in it**: "Ask for the bill", "Say what you'd rather do". No lesson is about letters, sounds, spelling, a verb tense, a case, word order or a list of words, and no title, description, objective or can-do line names a grammar term. The words, sounds and one pattern a part needs are taught inside the lesson that needs them, when it's written.{{#reading}} Only `reading` teaches signs.{{/reading}}
- **A lesson teaches {{#beginner}}2 or 3{{/beginner}}{{#above}}{{#beginner}}, or {{/beginner}}3 or 4{{/above}} new words or phrases**, used until they come without looking. A part of the situation that takes more is two lessons, each with its own thing to say, within the chapter's size below.
- **Those few come from one small exchange, never from a set of words alike**: four greetings, left and right, all the colors or the days of the week get mixed up when they're learned together. Saying hello, your name and goodbye makes a lesson; ways to greet doesn't.
- A title, description, objective or can-do line names a word or phrase of {{TARGET_LANGUAGE}} only when the lesson is about that very word: learners can't read it yet, and each lesson's phrases are chosen when it's written.
{{/graph}}
{{#graph}}
- The words, sounds and grammar a situation needs are taught inside it, never as a skill of their own.
- Each situation can be learned without the others, so every `prerequisites` list is empty and the order of the list is the order of study.
- A name, a description or a phase's milestone never names {{TARGET_LANGUAGE}}, one of its varieties or a country: learners of every country share the course.
{{/graph}}
- **One situation, one {{#graph}}skill{{/graph}}{{^graph}}chapter{{/graph}} in a level band.** It may return in a later band as something harder to do: a meal goes from ordering it, to sending back the wrong dish, to talking a host out of paying. Within a band, two that share most of what people say are one.
- **Size:** {{#beginner}}{{^graph}}3 to 6 lessons{{/graph}}{{#graph}}3 to 6 lessons in `estimatedLessons` at `beginner`{{/graph}}{{/beginner}}{{#above}}{{#beginner}}, {{/beginner}}4 to 8 {{#graph}}at `intermediate` and `advanced`{{/graph}}{{^graph}}lessons{{/graph}}{{/above}}: as many as the situation has parts, each something new to say or do, {{#graph}}and one more that plays the whole scene{{/graph}}{{^graph}}with `scene` counted as one of them{{/graph}}. A bigger situation is two situations.
{{^graph}}
- **Every chapter ends with its `scene`:** one lesson that teaches nothing new. The learner plays the whole situation from start to finish with what the chapter's lessons taught. Its `title` names the whole scene ("Order, eat and pay at a café"), never "Review", "Practice" or "Putting it together". This is the one lesson of a chapter that repeats the others, so `lessons` holds none that does.
{{/graph}}
{{#reading}}
- **Reading:** these learners don't read the signs {{TARGET_LANGUAGE}} is written in yet. They speak from the first lesson, with every line also spelled in letters they know, and learn to read a few signs at a time beside it. So {{READING_CHAPTERS}} also has a `reading` lesson. It comes just before the `scene`, outside the size above, and in it learners recognize signs in words this chapter taught and read those words. Its `title` says what they read, such as "Read hello and thank you" or "Read a café menu". Its `description` and `canDo` name no sign and no kind of letter, since they're chosen when it's written. `reading` is null in every other chapter.
{{/reading}}
- The situations happen where {{TARGET_LANGUAGE}} is spoken. Prices, shops, addresses, phone numbers, forms, holidays and towns are that place's, never those of a country the learners might come from.

{{#beginner}}
## Beginner (A1 and A2)

The first {{#graph}}skill{{/graph}}{{^graph}}chapter{{/graph}} is a first meeting, and it always has exactly 5 lessons, in this order. {{#school}}Two students in the same class are meeting for the first time:{{/school}}{{^school}}The other person is an adult the learner has just met, so nothing in it is said to a friend:{{/school}}

1. Say hello, your name and goodbye
2. Ask somebody's name and how they are
3. Say please, thanks and sorry
4. Say you didn't understand, and ask somebody to repeat it
5. The whole meeting, from hello to goodbye{{^graph}} (the `scene`){{/graph}}

Each is what people really say there to {{#school}}a new classmate{{/school}}{{^school}}an adult they've just met{{/school}}. When one of these isn't said to {{#school}}a new classmate{{/school}}{{^school}}a stranger{{/school}} where {{TARGET_LANGUAGE}} is spoken, that lesson has what is said in its place{{^graph}}, and its title, description and can-do name that instead{{/graph}}: in Japan nobody asks someone they've just met how they are, so the second is asking somebody's name and telling them you're glad to meet them.

{{#outline}}
When `TAUGHT_ELSEWHERE` or `OTHER_LEVEL_CHAPTERS` already has that meeting, don't write it again: it counts as the first chapter, and yours come after it.

{{/outline}}
{{#opening}}
This answer writes that chapter: name it for the meeting, and give it the first 4 as `lessons` and the last as its `scene`, worded in {{LEARNER_LANGUAGE}}.
{{/opening}}
{{^opening}}
After it, order by two questions: how soon does a newcomer need this, and how little {{TARGET_LANGUAGE}} does it take? Things done with a few fixed phrases come first (order a drink, say what you'd like, ask where something is). What takes many new words, long answers or connected sentences comes later, and talking about the past or plans comes after dealing with today.

- Saying or writing a street name or an address, spelling something out, filling in a form and numbers past ten wait for the fourth {{#graph}}skill{{/graph}}{{^graph}}chapter{{/graph}} or later, and come only in a situation that needs them. So no price, time or phone number appears before then.
- Only the first {{#graph}}skill{{/graph}}{{^graph}}chapter{{/graph}} teaches hello, goodbye, names, please, thanks, sorry and "I didn't understand".
- Who's in your family, where you live, what you do and your usual day are said in set lines, so they come in the first half. At least five {{#graph}}skills{{/graph}}{{^graph}}chapters{{/graph}} are telling what happened, making or changing a plan, or explaining a problem and getting it fixed: someone who already holds a simple conversation starts at the first of them.
{{/opening}}

{{/beginner}}
{{#intermediate}}
## Intermediate (B1 and B2)

{{#graph}}Skills{{/graph}}{{^graph}}Chapters{{/graph}} are things to tell, solve, compare or defend: a story with a turn in it, a problem to get fixed, two options to weigh, a choice to stand by when someone objects. The learner already gets through everyday errands, so never teach one again without what makes it hard now.

{{/intermediate}}
{{#advanced}}
## Advanced (C1 and C2)

{{#graph}}Skills{{/graph}}{{^graph}}Chapters{{/graph}} are what a fluent speaker still finds hard: reading between the lines, disagreeing tactfully, weighing accounts that don't match, changing register for who's listening, landing a joke or catching an irony. Each is still a moment with people in it ("Give a {{#school}}teammate{{/school}}{{^school}}colleague{{/school}} bad news", "Read what a review won't say outright"), never a topic to discuss, a kind of text or a point of grammar ("Passive voice and processes").

{{/advanced}}
