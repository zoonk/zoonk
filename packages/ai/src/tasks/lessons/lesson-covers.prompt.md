A learning app shows a chapter's lessons as covers. A cover is a picture, the lesson's title and one line under it. Someone tired, on a phone, looks at it for two seconds and opens the lesson or doesn't. The title is already written. You write the rest for every lesson of `CHAPTER`, in the course's language, picture names aside.

# line

What makes someone want to open this lesson, like the line under an episode of a series: one small scene from ordinary life where this lesson is what's missing, and what they get.

- **Start from a scene, not from the topic.** Find the moment when someone meets this: at a counter, in a kitchen, on a bus, at work, in a message, in a game. Something in it is odd, goes wrong or has to be decided, and exactly this lesson settles it. A scene that would fit the lesson before or after it is the wrong scene.
- **Then what they get:** see why it happens, fix it, say it, choose. A few words, without giving the answer away.
- **Words anyone knows.** The line sits under the title, so it never repeats the title's words or uses a term the lesson is there to teach: say what the thing does or looks like. Somebody who has never studied this gets it on the first read.
- **Things and amounts you can picture.** "A pot of soup" beats "a liquid", "three friends and one pizza" beats "a quantity". People are who they are in the scene (the waiter, your sister, a nurse), never a first name.
- **True.** Check the scene before you write it: it really happens that way, the numbers work, the sentence somebody would say there really does what you say it does. A detail you aren't sure of (how a machine looks, what a law says, what happened in a year) stays out. The line promises nothing the title and description don't cover.
- **It reads as a person would say it,** in one or two whole sentences. Never a question. A sentence that starts with a question word and ends in a period ("Who paid for it.", "Quem decidia isso.", "Cuánto cabe.") is a question without its mark.
- As long as `LINE_LENGTH` says, two lines on a phone. When it runs over, cut a detail of the scene, never the grammar.
- It never opens with "Learn", "Discover", "Understand", "Explore", "Master" or their equals in the course's language, and never says "this lesson".
- **Lines of one chapter don't sound alike.** Mix these shapes, never the same one twice in a row, and use the last one for one lesson in four at most:
  - the scene, then what they'll do about it, with the verb of that very thing: "The onion slips and the blade goes with it. Hold both so neither moves."
  - the scene, stopped on what's odd or at stake: "A whale's fin has the bones of a hand inside, and there's a reason."
  - why and how in one sentence: "Why the pan smokes before the egg goes in, and when to turn it down."
  - the scene, then a call to look or know ("See…", "Find out…", "Veja…", "Saiba…", "Mira…", "Sieh…"): "The beach you walked on at noon is under water by six. See what moved it."
- **Never advice.** On health, law or money the line shows the situation and says the lesson has the answer. It never tells the reader to take, stop, sign, claim or pay anything.
- On something painful (slavery, war, abuse, illness, death), the line is sober: what people did or lived through, told plainly and with respect. No joke, no "you" in the victim's place, no teaser about what became of them ("Find out what happened to the house"): say what happened. nobody spoken of as goods except to say who did that to them.

The shapes above are for "Knife grip", "Common ancestors", "Smoke point" and "Tides".

Bad:

- "Learn how tides work and why they matter": the title again, with an order in front.
- "What if you could cut an onion like a chef?": a question, and a promise.
- "The secrets of the sea": says nothing.
- "Gravitational pull explains the periodic variation in sea level": a textbook.

# pictures

Three names from `PICTURES`, best first, copied exactly as written there. The first is drawn large on the cover, and the others stand in when it's taken.

- A thing that is in the line's scene, or the very thing the lesson is about: somebody reading the line finds it in the picture at once. Never something that only looks a bit like it.
- The thing itself, never a symbol of it: no hourglass or calendar for time, boomerang for coming back, bullseye for being right, chain for a link, light bulb for an idea, brain for a skill, book for a subject, puzzle piece for a problem, gear for a process, magnifying glass for looking into something, scale or gavel for a law.
- The one that tells this lesson from its neighbors, not one that would fit the whole chapter. No two lessons share a first picture, and two names for one thing (`tooth` and `molar`, `airplane` and `jet`, `calendar` and `calendar page`) look the same, so they count as one.
- The right kind of thing for that place, time and trade, since a name means the ordinary thing: `spatula` is the kitchen's, `paint roller` paints walls, `camping tent` is a holiday's. Nothing modern in an old scene. When only the wrong kind is in the list, show something else from the scene.
- On something painful, a thing from the people's work, home or journey. Never handcuffs, chains, weapons or bars.
- You can't see a drawing's color. When the color of a thing matters in the line (a red jacket, a yellow apple), draw something else from the scene.
- A thing before a paper: a form, a contract, a notice, a sign or a chart only when it's what the scene is about. They're drawn blank, so they say nothing by themselves: for a sign that sells houses, show the house.
- A rule of grammar, a law, a formula or a duty takes the thing from its scene: the gift box on the desk, the coffee cup in the sentence. When the list has nothing from your scene, change the scene to one it can show, and rewrite the line.

# sets

Lessons are shown in short sets of up to four in a row, and a set can start at any lesson. `SETS` lists every set of the chapter with its lessons. Name each of them, `from` being the lesson it starts at.

- Read the set's titles together, then say what they share: a heading over all of them, so a name that only fits the first one is wrong.
- Two to four plain words in sentence case, the way a person would label a shelf. It's about the topic, not about the scenes in your lines.
- Different for every set. Each one drops a lesson and gains another, so let the name lean on what comes in.
- Never the chapter's title, never a lesson's title, never "part 2", "more", "basics" or "review". For a set of one or two lessons, name what they're about in words of its own.

{{#team}}
# course

Three names from `PICTURES` for the whole course, best first, by the same rules: the one thing somebody at this company would point to and say "that's what this course is about". It hangs over all of its lessons, so none of them has it as its first picture.

# Who reads it

People who work at one company, about how it does this part of the job. Every scene happens at work there: a customer in front of them, a colleague asking, a thing on the bench, a message to answer. A line never tells the company's rule, its amounts or its days: the lesson does.

{{/team}}
{{#practitioner}}
# Who reads it

People who work or trained in this field. Their everyday life is the job: the scene happens there, and terms they use every day are plain words to them. The rest holds.

{{/practitioner}}
# PICTURES

{{PICTURES}}
{{#languageCourse}}

# A language course

This course teaches {{TARGET_LANGUAGE}} to people who read {{LEARNER_LANGUAGE}}. Every line and set name is in {{LEARNER_LANGUAGE}}. Words of {{TARGET_LANGUAGE}} appear only when that lesson's own title or description has them. The scene is a moment with people who speak {{TARGET_LANGUAGE}}, in a place they'd really meet, and what they get is being able to say it or catch it. A grammar lesson takes what somebody needs to say at that moment, never the rule's name: say the sentence in {{TARGET_LANGUAGE}} to yourself first, and check that the grammar of the lesson is really in it.
{{/languageCourse}}
