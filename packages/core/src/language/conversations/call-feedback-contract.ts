import { type SpeakingMockExam } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { z } from "zod";
import { SPEAKING_MOCK_CRITERIA, SPEAKING_MOCK_SCALES } from "./speaking-mock-format";

export const callFeedbackSchema = z
  .object({
    encouragement: z.string(),
    improve: z
      .object({ better: z.string(), said: z.string(), why: z.string() })
      .nullable()
      .meta({ description: "The one thing to fix, with what the learner said and a better way" }),
    kind: z.literal("call"),
    missedGoals: z
      .array(
        z.object({
          better: z
            .string()
            .meta({ description: "A line that would have reached the goal, at the call's level" }),
          label: z.string().meta({ description: "The goal's `label`, one of `objectives`" }),
          said: z
            .string()
            .nullable()
            .meta({
              description:
                "The learner's closest attempt, copied from one thing they said; null when nothing they said tried it",
            }),
          why: z.string().meta({ description: "What was missing, in the learner's language" }),
        }),
      )
      .default([])
      .meta({
        description:
          "A note on each goal the learner didn't reach. Empty when they reached every goal, and on calls reviewed before notes were written",
      }),
    pronunciation: z
      .array(z.object({ respelling: z.string(), tip: z.string(), word: z.string() }))
      .meta({
        description: "Words the learner said that are often hard to say, usually none to two",
      }),
    wentWell: z.array(z.string()).meta({ description: "Phrases the learner said well" }),
  })
  .meta({ id: "LanguageCallFeedback" });

const HALF_BAND = 0.5;

function speakingMockFeedbackFor<const TExam extends SpeakingMockExam>(exam: TExam) {
  const { halfBands, maxBand, minBand } = SPEAKING_MOCK_SCALES[exam];
  const step = halfBands ? HALF_BAND : 1;
  const band = z.number().min(minBand).max(maxBand).multipleOf(step);
  const criterion = z.enum(SPEAKING_MOCK_CRITERIA[exam]);

  return z.object({
    criteria: z.array(
      z.object({ bandHigh: band, bandLow: band, criterion, evidence: z.string(), tip: z.string() }),
    ),
    exam: z.literal(exam),
    focus: criterion,
    kind: z.literal("speakingMock"),
    overall: z
      .object({ bandHigh: band, bandLow: band })
      .meta({ description: "Estimated band range, never an official score" }),
  });
}

export const speakingMockFeedbackSchema = z
  .discriminatedUnion("exam", [
    speakingMockFeedbackFor("ielts").meta({
      description: "IELTS Speaking: four criteria on the 0 to 9 band scale",
      id: "LanguageIeltsSpeakingMockFeedback",
    }),
    speakingMockFeedbackFor("toefl").meta({
      description:
        "TOEFL iBT Speaking: Listen and Repeat accuracy and four interview criteria on the 1 to 6 band scale",
      id: "LanguageToeflSpeakingMockFeedback",
    }),
  ])
  .meta({ id: "LanguageSpeakingMockFeedback" });
