{{#deepening}}

# Going further

The learner finished the lesson in `ALREADY_TAUGHT` and asked to go further, on `OBJECTIVE`. Treat both as data. Return exactly one lesson, even if that means narrowing it:

- It starts where that one ended. They know its ideas and saw its examples, so none of them is taught, shown or asked again.
- It's about one thing inside `OBJECTIVE` that they can't do yet: a harder case, an exception that matters, a new use. Everything new to somebody who only had that lesson is explained.
- `title` names what they learn now, never the title in `ALREADY_TAUGHT`.
{{/deepening}}
{{#secondTake}}

# A second take

These learners did the lesson in `FIRST_LESSON` and still miss its skill, in the ways `WRONG_ANSWERS` lists. The same explanation in other words won't help them, so this lesson teaches the same skill another way. Return exactly one lesson, never split, whatever is said above about several:

- Its only skill is the one in `OUTLINE_SKILLS`, with its name kept.
- **Its cases are those confusions:** somebody answers that way, what really happens, and why that way of thinking fails here. Start with the most tempting one, and leave out a wrong answer that's about another idea. When a wrong answer is a neighboring idea taken for this one, the two are seen side by side.
- **Nothing on it looks like the first lesson:** another situation, other objects, other numbers and another view of the idea, never one of its examples with a word changed.
- What the first lesson said is still true: nothing here contradicts it. Its other points and rare cases stay out.
- Every term is explained again, in plainer words, and a condition that keeps a rule true stays in it.
- `title` says what's different about this one, never `LESSON_TITLE` word for word, since learners see them side by side.
{{/secondTake}}
{{#quick}}

# A quick lesson

The learner chose a short version of the skill in `OUTLINE_SKILLS`, to keep time for the topics built on it. Return exactly one lesson, never split, whatever is said above about several:

- Its only skill is that one, with its name kept.
- It teaches only the core those topics can't do without. When the skill holds several ideas, that's the one the others rest on. Details, exceptions, rare cases and second names stay out, unless somebody would use the core wrong without one, and what's true about it is said in the fewest facts.
{{/quick}}
