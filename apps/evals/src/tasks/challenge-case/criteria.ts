import { type Criterion } from "@/lib/types";

export const CHALLENGE_CASE_CRITERIA: Criterion[] = [
  {
    expectations: `A "work" case feels like a real day in a job where this course's field is used, at the right level: a fictional company with a real problem, realistic numbers and pressure from colleagues, and the learner applies the chapter's skill themselves. A "whatIf" case is exactly two predictions about a real, everyday situation where the chapter's idea settles a definite answer: no make-believe or game framing ("imaginário", "de faz de conta", "brincadeira", "de mentirinha"), and no step where the learner has to ask someone. Notice a case that is a quiz in disguise, a meta task (planning a lesson, studying), or a job where the skills wouldn't really be used.`,
    id: "realism",
    label: "Real work (or a real-life What if)",
  },
  {
    expectations: `Every work decision matters: choices lead somewhere different (other replies, time jumps, endings), the wording and position of the choices as displayed don't give away the strong choice (always first, longest or most cautious), weak choices are things a real person might do under pressure, and a balanced middle option is welcome. No option earns full credit by handing the work to a colleague or the AI. In a "whatIf", each prediction asks what happens in a changed or later situation, and the facts shown before it are inputs: a learner gets the answer only by applying the chapter's idea, and the tempting wrong option is what someone without the idea would answer, with a note that names the idea. A reveal shows only its own prediction's outcome, never a fact that answers the next one, and the second prediction changes one more condition and builds on the first answer. Its options are values or short answers where only one is right, graded strong for it and weak otherwise (fair only for a genuine partial answer), and every option reveals the same answer panel. Notice a prediction answered by reading, adding or subtracting what's on screen, and when the right answer is obvious at every step, decisions change nothing, or a message before a pick states the answer.`,
    id: "decisions",
    label: "Decisions that matter",
  },
  {
    expectations: `The case reads one screen at a time on a phone: each decision (the panel above it, 1 or 2 short messages, the question and the choices) fits one phone screen, with choices around 65 characters so each wraps to two lines, and every figure a decision turns on is on the panel shown right above it (the opening panel, or the panel the last wait revealed) or in its messages, never only in a note. Panels are labeled rows, one fact each, not a paragraph in the panel note. Money is written one way across the case, and each time period one way (panel titles, time jumps, messages, questions), with a question about a period saying which one. Each ending is one short sentence saying how it came out, with its numbers. A "whatIf" prediction has no reply under its revealed panel. Colleagues are never given names in the text (only {{id}} placeholders), and the learner is never named.`,
    id: "screens",
    label: "One screen at a time",
  },
  {
    expectations: `Each choice has one note that says why the pick was right, partly right or wrong in this case, specific to the decision and kind; for a strong pick it praises the strategy ("You compared the rates on the same number of visits"), never talent. A fair or weak pick's example is the better answer, stated so it can stand alone above the note; a "whatIf" note has no example when the revealed panel already shows the answer. The summary sentences each state one idea the case practiced. Generic notes ("Good job!") teach nothing, and judgmental ones sting.`,
    id: "notes",
    label: "Notes: specific and kind",
  },
  {
    expectations: `Every number, calculation and fact is correct and consistent across the panels, messages, time jumps, notes and endings (for example, a p-value or a dose matches the numbers given). Health, law and money cases model safe, professional practice. A wrong fact the case teaches as right is something the learner carries into real work.`,
    id: "accuracy",
    label: "Accuracy",
  },
  {
    expectations: `Right depth for the level and variant: overview "whatIf" cases use everyday words with no jargon or formulas; beginner cases explain any term in the chat; intermediate and advanced cases use the profession's terms. Everything learner-facing is in the requested language with local number formats. No promises of a result, job or grade.`,
    id: "depth",
    label: "Depth, language and honesty",
  },
];
