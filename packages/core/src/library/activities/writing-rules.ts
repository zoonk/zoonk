import { type ActivityTemplateId } from "./activity-templates";
import { INPUT_RULES } from "./templates/_utils/program-fields";

/** How a program, a query or a pattern grows, for whoever writes one. */
const GROWING_PROGRAM = `
- It does something a person would really want (greets a customer, adds up a bill), about one situation from start to end, in six lines or fewer. Names, texts and data inside the code are in the lesson's language.
- \`opening\`: says what the example already does, and for whom.
- \`steps\`: two to four. Each adds one thing to what's there. They go from recognizing the lesson's idea to using it in a new place, and the last one is the lesson's move, without the example's words in it.
  - Each step starts from the program the last one finished, and the screen under it still shows what that one printed. So \`tell\` never says something is gone, wrong or different that the screen still shows. Only add to it or change one thing. Never take out a part that worked to ask for it again.
  - \`tell\`: one or two short sentences: what it does now, and what the person still can't see. Never how to write it.
  - \`ask\`: starts with a verb and says what the person should get ("Show the total too.").
  - \`answer\`: most steps need one piece. Put in the pieces everything a beginner could get wrong and nothing else: quotes, brackets and commas come with the piece they belong to.
  - \`others\`: one or two pieces somebody could really pick, that run and show something else. \`line\` says what the person would see with it, worked out from the code.
- \`free\`: one sentence of 15 words at most: one small thing to change in the finished program, and what to look for.
- Never describe an output you didn't work out: the app runs every piece, right and wrong.`;

/** What a tool's fields need to read well on its screens. Only its writer gets this, never the apps. */
export const WRITING_RULES: Partial<Record<ActivityTemplateId, string>> = {
  argumentBuilder:
    "Give two or three quotes and two or three reasons, each of 20 words at most. Every reason is about the strong quote.",
  balance:
    "Write two or three steps. Each `move` is one short action on both sides, as an answer to press (“Take away 3”), without its result.",
  board:
    "A card's `reason` names the fact in its `state` that settles it, true whatever was pressed.",
  categorize: `- \`prompt\` is asked under every case in the same words, and each answer completes it on its own. Ask what a person would ask in real life (“Does it fit?”, “Whose is it?”).
- \`groups\`: two or three answers of one to three words, never a definition.
- \`items\`: three to five cases about the same people and things, like one story. One fact decides a case, and at most one other tempts. Two cases next to each other differ in the one fact that decides, so the learner sees what changes the answer. A case's name is the thing itself, never a letter or a number.
- \`text\`: one short sentence of its own that says what this case is (“The shop bought a camera.”), in words that don't answer the question. What's the same in every case isn't said again.
- Every case and the \`example\` are drawn the same one way:
  - \`facts\`: a short record of two or three rows, a \`label\` of one to three words (“Bought by”, “Paid”) and a \`value\` of one to four (“the shop”, “not yet”). Every case has the same labels in the same order, so only the values change.
  - \`amounts\`: when a case compares amounts. The app draws the bars and the line.
  - \`quote\`: when a case is about words or an expression, the words themselves, with \`mark\` on the part the question is about.
  - None of them only when the picture or the \`excerpt\` already shows every fact.
- \`excerpt\`: a text the learner has to read to answer, of 45 words at most, only when reading it is the skill. Never background, rules or a reminder of the situation. When cases quote another text beside it, \`excerptTitle\` and each quote's \`title\` say which is which.
- \`clue\`: what settles the answer: one fact's label, or enough words copied exactly to be found once on the screen. Leave it out with \`amounts\`, and when the answer is that the text doesn't say it.
- \`why\` never repeats the answer as its reason. Each \`misses\` line points at the fact to look at again without saying the right answer.`,
  causeEffectChain:
    "The first link is the finished example the opening tells. Each event is a few words that read as an answer. No other listed event is also a direct effect of the same cause.",
  codeRunner: `${GROWING_PROGRAM} ${INPUT_RULES} Other languages read \`input\` on standard input (Scanner, scanf, readLine and the like), and what they read doesn't appear in the output. Use a single file, the standard library and no network. Keep output the same on every run and every device: no randomness, clock, time zone or locale formatting.`,
  codeTracer:
    "Keep the program to eight lines and three or four pauses. A pause's question asks what one name holds now, in under eight words. Each wrong option is the value a real misreading gives.",
  fillTable:
    "Give 2–3 columns and 1–3 rows keyed by column id. Give all headers unless placing them is the skill. Only spreadsheets have coordinates. One chip per selectable fact, then extra labels. Leave reference facts without chips. Every kind of piece needs at least two distinct choices. Make reading order fail. Amounts are hundredths with a unit, dates ISO. Type only one new amount, a sum of distinct same-unit facts with fixed rows. The result must be zero or positive. For a shortfall, label the gap clearly and subtract the smaller amount from the larger. Never print that result. Only allow any row order for interchangeable complete records.",
  findError:
    "`prompt` asks for the mistake (“Where does it go wrong?”). Three to five steps of 15 words at most, each saying in words what it does before any math (“Half of $90 comes off: $90 − $45 = $45”). The last one is the conclusion. `correction` is that step written right, in the same form. The opening says who worked this out and why it matters, never what kind of mistake is there.",
  formulaModel:
    "The check's question names the result to reach (“Get it to $4,000.”), and the learner sees it change as the slider moves.",
  guessReveal: "The opening tells why anyone would wonder, and never hints at the size.",
  keyboardFretboard:
    "The instrument starts at `start`. The words use landmarks on this instrument even if the plan assumes a different keyboard: locate notes relative to the black keys, as on a full piano. Never ask for a middle group, another octave or an unmarked keyboard. For a by-ear task, no word names the sound.",
  labeledDiagram:
    "Give a mix-up for each pair somebody could really confuse: how to tell one from the other by where it sits or how it looks.",
  lineCrossing: "`change` says what happened in the world, never which line or which way.",
  markText:
    "The text has 45 words at most, and one to three targets. Each `ask` is a question about what one passage does (“Where does he act as if she were still there?”), never with its words, and only one passage answers it. The others are just as plausible at a glance, and each has a `miss` that says what it shows instead.",
  matchPairs:
    "`prompt` is a question about one item (“What does it mean?”, “Which one do you use?”), never “Match”. The first pair is the finished example the opening tells. Each right side reads as an answer to the prompt, in a few words. Four or five pairs people really mix up, each with its `why`.",
  moleculeBuilder:
    "The opening says where people meet this molecule and what its formula counts. Offer every element the formula has and one the lesson named that it doesn't.",
  numberLine:
    "Each move's `label` says what happens in the story (“It warms up 5 degrees.”), never where it lands.",
  patternTester: GROWING_PROGRAM,
  processOrder:
    "Four to six steps. Each is one short sentence of ten words at most that answers “And then?”, about the same people and things. No step has a word that tells its place (“first”, “finally”). The opening tells the first step.",
  randomSimulation:
    "The guess's screen shows only the check's question and its answers. So that question alone says what one try is and what counts, in one sentence of 20 words at most, with nobody's name (“In how many of 100 evenings does at least one of three buses come late?”). The opening says who wonders and why.",
  scene:
    "Never name a setting the learner must choose or give away an inference. Teach every action and outcome first. The app supplies drawings, None and response choices. Omit views and labels. Give each thing a distinct name, each switch a label and two options in position order. Positions and start are strings of one bit per switch in order. Rows give one state index per thing, in order. Causes are zero-based thing indexes. Predict: one round per assigned position string, one variant with empty causes and only the assigned row, fair true. Use sun (state 0 emits), moon (0 dark, 1 lit) with barrier (0 between, 1 beyond) or indicators (0 dark, 1 lit) with switches. Observe: for every variant fill every combination exactly once, including the start. For strip items use optional fan (0 off, 1 on), then distance (0 far, 1 near without touching). States 0 to 3 lean in 16 degree steps. Only near in still air is fair. Compare with far at the same fan setting. Only the charged rod changes the angle there. Supply alternative variants with identical far rows and different charged rods, the same positive change, and a tie for largest near angle in at least one variant. With wind never change just the charged strip. For personA and personB use two action switches in that order, option 1 naming the check, start 00. One variant, fair only at 11. State 0 eyes closed, 1 opens eyes. Each stays at rest until checked, then keeps that response independently.",
  sourceComparison:
    "`markPrompt` asks the same about either source, in a person's words (“Who does this writer blame?”). Each source has one right passage and at least one other, and an excerpt of 40 words at most. Every excerpt reads easily today, with nothing to gloss. Quote a real person only in words you're sure they wrote. Otherwise both writers are ordinary people described by what they were (“A baker, two streets away”), and the opening says their letters were written for this lesson. Each passage that isn't the target has a `miss` that says what it shows instead.",
  sqlPlayground: GROWING_PROGRAM,
  stepSolver:
    "The problem stays on every screen, in 25 words at most. Each step's prompt is a short question (“What comes first?”), and each choice is a few words.",
  timeline:
    "No label says its year or its order. List the events so that each can be reasoned from the ones already placed. An event's name reads inside a question.",
};
