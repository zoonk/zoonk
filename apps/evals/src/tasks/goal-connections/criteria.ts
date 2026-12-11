import { type Criterion } from "@/lib/types";

export const GOAL_CONNECTIONS_CRITERIA: Criterion[] = [
  {
    expectations: `Each sentence names the part of the question its skill settles, in the question's own terms: which case it tells apart, which step of the answer it decides, which mistake it prevents. It is true of that skill alone. A sentence that would fit any skill of the path ("helps understand the topic", "a key part of the answer"), or only restates the skill's name, tells the learner nothing about why this lesson is in their path, so they skip it or start it without knowing what to look for. A skill marked "needed by" says what those later steps need from it; an "outcome" skill names the earlier parts it brings together and the answer it reaches. The same Library skill under two different questions gets two different sentences, each about its own question.`,
    id: "settles",
    label: "What each skill settles in the question",
  },
  {
    expectations: `Every sentence is true. It says the skill's role, never the content: no numbers, cut-offs, doses or rules the lesson teaches, since a one-line sentence can't carry their conditions. It never overclaims: a test, a sign or a rule usually narrows an answer rather than deciding it alone. In health and law, a sentence that says one test or one finding decides the answer by itself, or that reads as a diagnosis or legal advice, teaches the learner something false before the lesson starts.`,
    id: "accuracy",
    label: "True, and never overclaimed",
  },
  {
    expectations: `Each sentence is one light line a learner reads on a phone under the lesson's title before deciding to start it: one sentence of about 15 words, in the requested language as its own speakers write it, with no quotes, lists or em dashes. It is about the skill and the question, never to the learner: no "you will", no "your", no instructions, no praise, and no words that agree with the reader's gender. A long sentence is a wall on a phone that a tired learner skips. Null is right only for a skill whose name already says how it answers the question; a null for a skill that later skills need, or for one whose name doesn't say its role, leaves a lesson with no line.`,
    id: "phoneLine",
    label: "One light line under a lesson title",
  },
];
