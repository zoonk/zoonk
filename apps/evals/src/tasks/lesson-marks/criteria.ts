import { type Criterion } from "@/lib/types";

export const LESSON_MARKS_CRITERIA: Criterion[] = [
  {
    expectations: `Check each "about" line, which the learner reads BEFORE the lesson. It names the topic or the question its idea answers, in the lesson's language, aiming for 60 characters or fewer. It never states or paraphrases the idea's conclusion: no rule, definition, cause, number, outcome or verdict a learner could answer the idea's question from. A line that gives its idea's answer away spoils the question the lesson is built on; one that hints at it strongly is a smaller cost.`,
    id: "about",
    label: "About lines that don't give the answer away",
  },
  {
    expectations: `Check each screen's idea: the map idea the screen teaches or asks about; a question mixing two ideas takes the later one. An explanation or worked example teaching several ideas at once, such as an overview of the whole process or a recap, has none, unless one idea is about all of them. Explanations and worked examples follow the map's order, since the learner sees "Idea 2 of 4" above each: code already hid and counted any of their ideas that went back in that order, so that screen's \`ideaIndex\` in \`marks\` is null while its \`idea\` in \`raw\`, which counts from 1, still names the idea the model chose. Judge a hidden idea as the screen's own, without counting the hiding again, and judge every other missing idea as usual. A screen under the wrong idea, an overview placed under one idea included, shows the learner the wrong place in the map.`,
    id: "ideas",
    label: "Each screen under its idea",
  },
  {
    expectations: `Check the underlines and examples that code kept (it already dropped the inexact ones). An underline is the short phrase stating the screen's main point, not the bold term alone and not most of a sentence; many screens rightly have none, so a missing underline is never a flaw. An example frames the sentences that give a concrete case (a person, a number, an everyday situation), never the rule itself. An underline on a side detail, or an example that frames the rule, points the learner at the wrong sentence.`,
    id: "marks",
    label: "Underlines on the main point, examples on the case",
  },
  {
    expectations: `Check the icons. Only screens the input marks "may get an icon" have one, and each of them does unless its case has no concrete thing besides its idea's icon. Each names in English one concrete, drawable, generic thing: a screen's icon is a thing its own text names or describes, and an idea's is the thing, or failing that a common symbol, a learner connects with the idea at a glance. An idea about a fictional character shows that character, by a name that means nobody and nothing else, and only one idea shows each character. Otherwise never a person, a face, a brand, a named place, text or a number. Generic fillers (clipboard, document, money bag, magnifying glass, lightbulb) count as weak unless the screen is about that object. The same thing keeps the same name across the lesson. All lessons share one drawing per name, made only from the name and its search words, so together they say which thing it is when a word has two meanings, and a special kind or state the lesson needs is in the name. The ideas' icons all show different things, so the map tells the ideas apart: when ideas are stages or kinds of one thing, each icon shows what sets its idea apart, not the subject they share. A screen's icon shows its own case and never the same thing as its idea's icon or a variant of it, since the idea's icon already sits above the screen. An icon that suggests something wrong, two ideas showing the same thing, or a screen repeating its idea's icon misleads the learner or blurs the map; several weak icons are a smaller cost.`,
    id: "icons",
    label: "Concrete, fitting icons",
  },
];
