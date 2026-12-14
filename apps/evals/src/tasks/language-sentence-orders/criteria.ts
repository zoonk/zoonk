import { type Criterion } from "@/lib/types";

export const SENTENCE_ORDERS_CRITERIA: Criterion[] = [
  {
    expectations: `Every kept order is one a native teacher would accept as a correct answer: grammatical, said in everyday speech, and with the same meaning as the lesson's own order (the same doer and object, each word in the same clause, the same scope of a negation or "only", still a question when it was one). A fronted or topicalized phrase native speakers really say is fine, and so is a word native speakers drop without losing meaning, such as a subject pronoun the verb already shows. A single kept order that is ungrammatical, that native speakers don't say, that changes the meaning, or that leaves out a word carrying meaning (a negation, a time, a subject nothing else shows) is a serious error: the app would mark a learner's wrong sentence right.`,
    id: "precision",
    label: "Only correct orders",
  },
  {
    expectations: `The common, natural other orders are kept, such as a time phrase moved to the other end or a clause before or after the main one where both are everyday speech, and the lesson's sentence without a subject pronoun its language drops. A missing order costs less than a wrong one; an empty list is right when the order is fixed.`,
    id: "recall",
    label: "Common orders found",
  },
];
