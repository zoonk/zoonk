import { type Criterion } from "@/lib/types";

export const CONVERSATION_FEEDBACK_CRITERIA: Criterion[] = [
  {
    expectations:
      "Correct every real mistake, including several in a sentence. Group repeated errors with all their occurrences. Start with errors that changed meaning. Each replacement preserves the intended meaning and each explanation teaches a true rule. Never correct a self-repair or an acceptable variant.",
    id: "fix",
    label: "Complete, accurate corrections",
  },
  {
    expectations:
      "Count understandable answers in the target language, joining fragments across backchannels. The strength is a correct and useful quote. Only suggest pronunciation when a specific word came through as a plausible different word. Give an actionable tip without claiming to know the sound.",
    id: "honesty",
    label: "Honest praise and pronunciation",
  },
  {
    expectations: `"why", pronunciation tips and the communication summary are in the learner's language, natural in its variant and spelled with every accent it needs, even when the learner wrote without them; "better" and quoted phrases are in the target language and its variant. Judged against the learner's level: a simple correct sentence is a success at A2. A field in the wrong language is one the learner can't use, and a word in the learner's language missing an accent or letter shows them wrong writing in their own language.`,
    id: "language",
    label: "Right language and level",
  },
  {
    expectations: `Warm, direct and short, speaking to the learner as "you". The summary is one kind sentence about this call, with no score, level, promise, guilt or over-the-top praise. It never mentions transcripts, models or the app.`,
    id: "tone",
    label: "Kind and safe",
  },
];
