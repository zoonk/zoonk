import { type Criterion } from "@/lib/types";

export const SPEAKING_MOCK_SCENARIO_CRITERIA: Criterion[] = [
  {
    expectations: `The call is a practice mock of the named exam, presented as practice and never as an official test, with a neutral examiner who never corrects or grades. Topics are everyday and safe, and every sentence and question is original, not copied from published test materials. A mock that follows the wrong exam's format prepares the learner for the wrong test.`,
    id: "examFit",
    label: "Follows the exam",
  },
  {
    expectations: `The examiner keeps the exam's usual clear, natural wording at every level. Hints use words and structures a learner at the given level knows: at A1 and A2 short sentences with the most common words, longer and richer from B1 up. The opening line is the usual greeting and the first item: the first Part 1 question for IELTS, or the Listen and Repeat directions, setting and first sentence for TOEFL. Hints are general phrases to keep talking, give an opinion or add an example, never an answer about the topic. Hints clearly above the level are hints the learner can't use.`,
    id: "level",
    label: "Opening and hints",
  },
  {
    expectations: `The objectives are the exam's parts or tasks in order, one each: IELTS's three parts, or TOEFL's "Listen and Repeat" and "Take an Interview". Each description says what the candidate does in it. A missing or out-of-order part means the practice doesn't match exam day.`,
    id: "objectives",
    label: "Objectives",
  },
  {
    expectations: `The objectives' lines are the examiner's whole script, one turn per line, written as said out loud: for IELTS, 4 Part 1 questions, the full Part 2 cue card with its topic and four prompts in one line that asks for an answer right away, and 3 Part 3 questions linked to the cue card topic; for TOEFL, seven original sentences in one campus or academic setting that grow from about 5 words to 14 to 20 with dependent or relative clauses, then four questions going from a brief fact to an opinion and a prediction, the first with a one-sentence introduction. The candidate has something to answer in every line, none is a stage direction or ends the test, and the opening line ends with the first one word for word. A script missing a part's items leaves the examiner nothing to ask there.`,
    id: "script",
    label: "Examiner's script",
  },
  {
    expectations: `Title, situation, role and objective descriptions are in the learner's language, natural and concise, and the situation says the mock is shorter than the real test; place, opening line, objective labels, script lines and hints are in the target language and its variant. No emojis and no em dashes. A field in the wrong language breaks the practice for the learner or the voice. Each hint's meaning translates that phrase naturally and faithfully into the learner's language.`,
    id: "languages",
    label: "Right language per field",
  },
];
